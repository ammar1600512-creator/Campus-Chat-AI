import { Ionicons } from '@expo/vector-icons';
import type {
  StudyChatRequest,
  StudyChatRequestMode,
} from '@workspace/api-client-react';
import { fetch as expoFetch } from 'expo/fetch';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import Animated, {
  FadeInDown,
  FadeInUp,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import {
  type Conversation,
  type StudyMessage,
  loadConversations,
  saveConversations,
} from '@/lib/conversations';

const modes: { id: StudyChatRequestMode; label: string; icon: string }[] = [
  { id: 'tutor', label: 'Study with me', icon: 'school-outline' },
  { id: 'explain', label: 'Explain', icon: 'bulb-outline' },
  { id: 'summarize', label: 'Summarize', icon: 'reader-outline' },
  { id: 'quiz', label: 'Quiz me', icon: 'help-circle-outline' },
];

const suggestions: {
  mode: StudyChatRequestMode;
  title: string;
  subtitle: string;
  prompt: string;
  icon: string;
}[] = [
  {
    mode: 'explain',
    title: 'Make it click',
    subtitle: 'Get a clear, simple explanation',
    prompt: 'Explain a difficult topic from one of my university courses in simple terms.',
    icon: 'bulb-outline',
  },
  {
    mode: 'summarize',
    title: 'Tidy up my notes',
    subtitle: 'Turn notes into key takeaways',
    prompt: 'I want to summarize my study notes. I will paste them next.',
    icon: 'reader-outline',
  },
  {
    mode: 'quiz',
    title: 'Check what I know',
    subtitle: 'Create a quick practice quiz',
    prompt: 'Make me a practice quiz. I will tell you the topic or paste my notes.',
    icon: 'help-circle-outline',
  },
];

let idCounter = 0;
function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

function readSseEvent(line: string): { content?: string; done?: boolean; error?: string } | null {
  if (!line.startsWith('data: ')) return null;
  const payload = line.slice(6).trim();
  if (payload === '[DONE]') return { done: true };
  try {
    return JSON.parse(payload) as { content?: string; done?: boolean; error?: string };
  } catch {
    return null;
  }
}

function TypingDot({ delay, color }: { delay: number; color: string }) {
  const progress = useSharedValue(0.35);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420 }),
          withTiming(0.35, { duration: 420 }),
        ),
        -1,
      ),
    );
  }, [delay, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.8 + progress.value * 0.2 }],
  }));

  return (
    <Animated.View
      style={[styles.typingDot, { backgroundColor: color }, animatedStyle]}
    />
  );
}

function MessageRow({
  message,
  colors,
}: {
  message: StudyMessage;
  colors: ReturnType<typeof useColors>;
}) {
  const isUser = message.role === 'user';
  const messageText = (
    <Text
      selectable
      style={[
        styles.messageText,
        { color: isUser ? colors.primaryForeground : colors.foreground },
      ]}
    >
      {message.content}
    </Text>
  );

  return (
    <Animated.View
      entering={FadeInUp.duration(260).springify()}
      style={[styles.messageRow, isUser ? styles.userRow : styles.assistantRow]}
    >
      {!isUser && (
        <View style={[styles.assistantMark, { backgroundColor: colors.accent }]}>
          <Ionicons name="sparkles-outline" size={15} color={colors.primary} />
        </View>
      )}
      {isUser ? (
        <LinearGradient
          colors={[colors.rainbowBlue, colors.rainbowViolet, colors.rainbowPink]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[styles.messageBubble, styles.userBubble]}
        >
          {messageText}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.messageBubble,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {messageText}
        </View>
      )}
    </Animated.View>
  );
}

export default function StudyChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const suggestionBackgrounds = [
    colors.rainbowPalePink,
    colors.rainbowPaleBlue,
    colors.rainbowPaleYellow,
  ];
  const suggestionForegrounds = [
    colors.rainbowPink,
    colors.rainbowBlue,
    colors.rainbowOrange,
  ];
  const conversationsRef = useRef<Conversation[]>([]);
  const messagesRef = useRef<StudyMessage[]>([]);
  const isStreamingRef = useRef(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<StudyMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<StudyChatRequestMode>('tutor');
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    loadConversations()
      .then((loaded) => {
        if (!mounted) return;
        conversationsRef.current = loaded;
        setConversations(loaded);
      })
      .catch(() => {
        if (mounted) {
          setError('Saved chats could not be opened. You can still start a new conversation.');
        }
      })
      .finally(() => {
        if (mounted) setLoadingHistory(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const updateMessages = (next: StudyMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  };

  const persistConversation = async (
    existingId: string | null,
    nextMessages: StudyMessage[],
    mode: StudyChatRequestMode,
  ) => {
    const id = existingId ?? createId('chat');
    const firstQuestion = nextMessages.find((message) => message.role === 'user')?.content;
    const existing = conversationsRef.current.find((conversation) => conversation.id === id);
    const conversation: Conversation = {
      id,
      title: firstQuestion?.trim().slice(0, 54) || 'New study chat',
      updatedAt: new Date().toISOString(),
      mode,
      messages: nextMessages,
    };
    const nextConversations = [
      conversation,
      ...conversationsRef.current.filter((item) => item.id !== id),
    ];
    conversationsRef.current = nextConversations;
    setConversations(nextConversations);
    setConversationId(id);
    await saveConversations(nextConversations);
    return existing?.id ?? id;
  };

  const streamReply = async (
    turnMessages: StudyMessage[],
    existingId: string | null,
    mode: StudyChatRequestMode,
  ) => {
    if (isStreamingRef.current || loadingHistory) return;
    isStreamingRef.current = true;
    setIsStreaming(true);
    setError(null);
    updateMessages(turnMessages);

    let savedConversationId = existingId;
    let assistantId: string | null = null;
    let fullResponse = '';

    try {
      savedConversationId = await persistConversation(existingId, turnMessages, mode);
      const domain = process.env.EXPO_PUBLIC_DOMAIN;
      if (!domain) {
        throw new Error('The chat service is not configured for this preview.');
      }
      const origin = domain.startsWith('http') ? domain : `https://${domain}`;
      const body: StudyChatRequest = {
        mode,
        messages: turnMessages.slice(-12).map(({ role, content }) => ({ role, content })),
      };
      const response = await expoFetch(`${origin}/api/study/chat`, {
        method: 'POST',
        headers: {
          Accept: 'text/event-stream',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
        throw new Error(
          typeof payload?.error === 'string'
            ? payload.error
            : 'The study assistant could not answer right now.',
        );
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('This device could not open the chat response.');
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedDone = false;

      const handleLine = (line: string) => {
        const event = readSseEvent(line);
        if (!event) return;
        if (event.error) throw new Error(event.error);
        if (event.done) {
          receivedDone = true;
          return;
        }
        if (typeof event.content !== 'string' || !event.content) return;
        fullResponse += event.content;
        if (!assistantId) assistantId = createId('answer');
        const current = messagesRef.current;
        const last = current[current.length - 1];
        if (last?.id === assistantId) {
          updateMessages([...current.slice(0, -1), { ...last, content: fullResponse }]);
        } else {
          updateMessages([
            ...current,
            { id: assistantId, role: 'assistant', content: fullResponse },
          ]);
        }
      };

      while (!receivedDone) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) handleLine(line.trimEnd());
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer.trimEnd());
      if (!fullResponse.trim()) {
        throw new Error('No answer came back. Please try again.');
      }
      await persistConversation(savedConversationId, messagesRef.current, mode);
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : 'Something interrupted the reply. Please try again.';
      setError(message);
      if (savedConversationId) {
        try {
          await persistConversation(savedConversationId, messagesRef.current, mode);
        } catch {
          setError('The reply was interrupted and this chat could not be saved.');
        }
      }
    } finally {
      isStreamingRef.current = false;
      setIsStreaming(false);
    }
  };

  const sendMessage = (text: string, mode = activeMode) => {
    const clean = text.trim();
    if (!clean || isStreamingRef.current || loadingHistory) return;
    Keyboard.dismiss();
    setInput('');
    const next = [
      ...messagesRef.current,
      { id: createId('question'), role: 'user' as const, content: clean },
    ];
    void streamReply(next, conversationId, mode);
  };

  const retryLastQuestion = () => {
    const current = messagesRef.current;
    let lastUserIndex = -1;
    for (let index = current.length - 1; index >= 0; index -= 1) {
      if (current[index]?.role === 'user') {
        lastUserIndex = index;
        break;
      }
    }
    if (lastUserIndex < 0) return;
    const retryMessages = current.slice(0, lastUserIndex + 1);
    updateMessages(retryMessages);
    void streamReply(retryMessages, conversationId, activeMode);
  };

  const startSuggestion = (
    prompt: string,
    mode: StudyChatRequestMode,
  ) => {
    setActiveMode(mode);
    sendMessage(prompt, mode);
  };

  const startNewChat = () => {
    if (isStreamingRef.current) return;
    updateMessages([]);
    setConversationId(null);
    setActiveMode('tutor');
    setInput('');
    setError(null);
    setHistoryOpen(false);
  };

  const openConversation = (conversation: Conversation) => {
    if (isStreamingRef.current) return;
    setConversationId(conversation.id);
    setActiveMode(conversation.mode);
    updateMessages(conversation.messages);
    setError(null);
    setHistoryOpen(false);
  };

  const deleteConversation = (id: string) => {
    Alert.alert('Delete this chat?', 'This removes the saved conversation from this device.', [
      { text: 'Keep chat', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const next = conversationsRef.current.filter((conversation) => conversation.id !== id);
          conversationsRef.current = next;
          setConversations(next);
          void saveConversations(next).catch(() =>
            setError('This chat could not be deleted. Please try again.'),
          );
          if (conversationId === id) startNewChat();
        },
      },
    ]);
  };

  const topInset = insets.top + (Platform.OS === 'web' ? 67 : 0);
  const composerInset =
    Math.max(insets.bottom, 10) + (Platform.OS === 'web' ? 34 : 0);
  const canSend = Boolean(input.trim() && !isStreaming && !loadingHistory);

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[
          colors.rainbowPalePink,
          colors.rainbowPaleYellow,
          colors.background,
          colors.rainbowPaleBlue,
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.screenWash}
      />
      <View style={[styles.header, { paddingTop: topInset, borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open chat history"
          testID="open-history"
          onPress={() => setHistoryOpen(true)}
          style={styles.headerIcon}
        >
          <Ionicons name="time-outline" size={22} color={colors.foreground} />
        </Pressable>
        <View style={styles.brand}>
          <Animated.View
            entering={ZoomIn.duration(450).springify()}
            style={styles.brandMark}
          >
            <LinearGradient
              colors={[
                colors.rainbowPink,
                colors.rainbowOrange,
                colors.rainbowYellow,
                colors.rainbowGreen,
                colors.rainbowBlue,
                colors.rainbowViolet,
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.brandGradient}
            >
              <Ionicons name="book-outline" size={17} color={colors.primaryForeground} />
            </LinearGradient>
          </Animated.View>
          <View>
            <Text style={[styles.brandName, { color: colors.foreground }]}>Uni AI</Text>
            <Text style={[styles.brandCaption, { color: colors.mutedForeground }]}>
              Your study space
            </Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a new chat"
          testID="new-chat"
          onPress={startNewChat}
          disabled={isStreaming}
          style={[styles.headerIcon, isStreaming && styles.disabled]}
        >
          <Ionicons name="create-outline" size={22} color={colors.foreground} />
        </Pressable>
      </View>

      {messages.length === 0 ? (
        <ScrollView
          style={styles.emptyScroll}
          contentContainerStyle={styles.welcomeContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            entering={FadeInDown.duration(380)}
          >
            <LinearGradient
              colors={[
                colors.rainbowPalePink,
                colors.rainbowPaleYellow,
                colors.rainbowPaleBlue,
              ]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.welcomeBadge}
            >
              <Ionicons name="sparkles-outline" size={14} color={colors.primary} />
              <Text style={[styles.welcomeBadgeText, { color: colors.accentForeground }]}>
                MADE FOR THE WAY YOU LEARN
              </Text>
            </LinearGradient>
          </Animated.View>
          <Animated.Text
            entering={FadeInDown.delay(90).duration(440)}
            style={[styles.welcomeTitle, { color: colors.foreground }]}
          >
            What are you{'\n'}working on?
          </Animated.Text>
          <LinearGradient
            colors={[
              colors.rainbowPink,
              colors.rainbowOrange,
              colors.rainbowYellow,
              colors.rainbowGreen,
              colors.rainbowBlue,
              colors.rainbowViolet,
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.rainbowUnderline}
          />
          <Animated.Text
            entering={FadeInDown.delay(170).duration(440)}
            style={[styles.welcomeSubtitle, { color: colors.mutedForeground }]}
          >
            Bring a tough topic, a page of notes, or a question from class. We’ll work through it together.
          </Animated.Text>

          <View style={styles.suggestions}>
            {suggestions.map((item, index) => (
              <Animated.View
                key={item.mode}
                entering={FadeInUp.delay(250 + index * 90).duration(420)}
              >
                <Pressable
                  accessibilityRole="button"
                  testID={`suggestion-${item.mode}`}
                  onPress={() => startSuggestion(item.prompt, item.mode)}
                  disabled={loadingHistory || isStreaming}
                  style={({ pressed }) => [
                    styles.suggestionCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.84 : 1,
                      transform: [{ scale: pressed ? 0.985 : 1 }],
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.suggestionIcon,
                      { backgroundColor: suggestionBackgrounds[index] },
                    ]}
                  >
                    <Ionicons
                      name={item.icon as keyof typeof Ionicons.glyphMap}
                      size={19}
                      color={suggestionForegrounds[index]}
                    />
                  </View>
                  <View style={styles.suggestionCopy}>
                    <Text style={[styles.suggestionTitle, { color: colors.foreground }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.suggestionSubtitle, { color: colors.mutedForeground }]}>
                      {item.subtitle}
                    </Text>
                  </View>
                  <Ionicons name="arrow-up-outline" size={17} color={colors.mutedForeground} />
                </Pressable>
              </Animated.View>
            ))}
          </View>

          <View style={[styles.localNote, { borderColor: colors.border }]}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.mutedForeground} />
            <Text style={[styles.localNoteText, { color: colors.mutedForeground }]}>
              Chat history is saved on this device.
            </Text>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={[...messages].reverse()}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <MessageRow message={item} colors={colors} />}
          inverted
          contentContainerStyle={styles.messageList}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            isStreaming && !messages.some((message) => message.role === 'assistant' && message.id === messages[messages.length - 1]?.id)
              ? (
                <View style={styles.typingRow}>
                  <View style={styles.typingDots}>
                    <TypingDot delay={0} color={colors.primary} />
                    <TypingDot delay={150} color={colors.primary} />
                    <TypingDot delay={300} color={colors.primary} />
                  </View>
                  <Text style={[styles.typingText, { color: colors.mutedForeground }]}>
                    Thinking through it…
                  </Text>
                </View>
              )
              : undefined
          }
        />
      )}

      <View style={[styles.composerArea, { borderTopColor: colors.border, paddingBottom: composerInset }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.modeList}
          keyboardShouldPersistTaps="handled"
        >
          {modes.map((mode) => {
            const selected = activeMode === mode.id;
            return (
              <Pressable
                key={mode.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                testID={`mode-${mode.id}`}
                onPress={() => setActiveMode(mode.id)}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: selected ? colors.accent : colors.card,
                    borderColor: selected ? colors.accent : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={mode.icon as keyof typeof Ionicons.glyphMap}
                  size={15}
                  color={selected ? colors.primary : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.modeLabel,
                    { color: selected ? colors.accentForeground : colors.mutedForeground },
                  ]}
                >
                  {mode.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {error && (
          <View style={[styles.errorRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.errorText, { color: colors.destructive }]} numberOfLines={2}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry the last question"
              testID="retry-chat"
              onPress={retryLastQuestion}
              disabled={isStreaming}
              hitSlop={8}
            >
              <Ionicons name="refresh-outline" size={19} color={colors.primary} />
            </Pressable>
          </View>
        )}
        <View style={[styles.composer, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TextInput
            accessibilityLabel="Message your study assistant"
            testID="chat-input"
            value={input}
            onChangeText={setInput}
            placeholder="Ask a question or paste your notes…"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { color: colors.foreground }]}
            multiline
            maxLength={4000}
            blurOnSubmit={false}
            returnKeyType="default"
            editable={!isStreaming && !loadingHistory}
            onSubmitEditing={() => sendMessage(input)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isStreaming ? 'Sending message' : 'Send message'}
            testID="send-message"
            onPress={() => sendMessage(input)}
            disabled={!input.trim() || isStreaming || loadingHistory}
            style={({ pressed }) => [
              styles.sendButton,
              {
                backgroundColor:
                  canSend ? 'transparent' : colors.muted,
                opacity: pressed ? 0.75 : 1,
                transform: [{ scale: pressed ? 0.92 : 1 }],
              },
            ]}
          >
            {isStreaming ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : canSend ? (
              <LinearGradient
                colors={[colors.rainbowBlue, colors.rainbowViolet, colors.rainbowPink]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.sendGradient}
              >
                <Ionicons name="arrow-up" size={19} color={colors.primaryForeground} />
              </LinearGradient>
            ) : (
              <Ionicons
                name="arrow-up"
                size={19}
                color={input.trim() ? colors.primaryForeground : colors.mutedForeground}
              />
            )}
          </Pressable>
        </View>
        <Text style={[styles.disclaimer, { color: colors.mutedForeground }]}>
          AI can make mistakes. Double-check important course details.
        </Text>
      </View>

      <Modal
        visible={historyOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close chat history"
            style={styles.modalScrim}
            onPress={() => setHistoryOpen(false)}
          />
          <View style={[styles.historySheet, { backgroundColor: colors.background, paddingBottom: composerInset }]}>
            <View style={styles.sheetHandleRow}>
              <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
            </View>
            <View style={styles.historyHeader}>
              <View>
                <Text style={[styles.historyTitle, { color: colors.foreground }]}>Your study chats</Text>
                <Text style={[styles.historySubtitle, { color: colors.mutedForeground }]}>
                  Saved on this device
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close history"
                onPress={() => setHistoryOpen(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={23} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              testID="history-new-chat"
              onPress={startNewChat}
              style={[styles.newChatButton, { backgroundColor: colors.primary }]}
            >
              <Ionicons name="add" size={18} color={colors.primaryForeground} />
              <Text style={[styles.newChatText, { color: colors.primaryForeground }]}>New study chat</Text>
            </Pressable>
            {conversations.length === 0 ? (
              <View style={styles.historyEmpty}>
                {loadingHistory ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <>
                    <Ionicons name="chatbubble-ellipses-outline" size={27} color={colors.mutedForeground} />
                    <Text style={[styles.historyEmptyText, { color: colors.mutedForeground }]}>
                      Your conversations will appear here.
                    </Text>
                  </>
                )}
              </View>
            ) : (
              <FlatList
                data={conversations}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.historyList}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <View style={[styles.historyItem, { borderBottomColor: colors.border }]}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openConversation(item)}
                      style={styles.historyItemMain}
                    >
                      <View style={[styles.historyItemIcon, { backgroundColor: colors.card }]}>
                        <Ionicons name="chatbubble-outline" size={17} color={colors.primary} />
                      </View>
                      <View style={styles.historyItemCopy}>
                        <Text style={[styles.historyItemTitle, { color: colors.foreground }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={[styles.historyItemDate, { color: colors.mutedForeground }]}>
                          {new Date(item.updatedAt).toLocaleDateString()}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${item.title}`}
                      onPress={() => deleteConversation(item.id)}
                      hitSlop={10}
                      style={styles.deleteButton}
                    >
                      <Ionicons name="trash-outline" size={17} color={colors.mutedForeground} />
                    </Pressable>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  screenWash: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  header: {
    minHeight: 70,
    paddingHorizontal: 18,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  brandGradient: { width: '100%', height: '100%', borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  brandName: { fontSize: 16, fontWeight: '700', letterSpacing: -0.3 },
  brandCaption: { fontSize: 11, marginTop: 2 },
  emptyScroll: { flex: 1 },
  welcomeContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingTop: 26, paddingBottom: 24 },
  welcomeBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 99 },
  welcomeBadgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  welcomeTitle: { fontSize: 37, lineHeight: 42, fontWeight: '700', letterSpacing: -1.4, marginTop: 19 },
  rainbowUnderline: { width: 148, height: 6, borderRadius: 99, marginTop: 12 },
  welcomeSubtitle: { fontSize: 15, lineHeight: 22, marginTop: 9, maxWidth: 370 },
  suggestions: { gap: 10, marginTop: 26 },
  suggestionCard: { minHeight: 69, borderWidth: 1, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12 },
  suggestionIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  suggestionCopy: { flex: 1, gap: 4 },
  suggestionTitle: { fontSize: 14, fontWeight: '600' },
  suggestionSubtitle: { fontSize: 12 },
  localNote: { alignSelf: 'center', marginTop: 22, borderWidth: 1, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 7 },
  localNoteText: { fontSize: 11 },
  messageList: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 20, gap: 16 },
  messageRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  userRow: { justifyContent: 'flex-end' },
  assistantRow: { justifyContent: 'flex-start' },
  assistantMark: { width: 27, height: 27, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  messageBubble: { maxWidth: '84%', borderWidth: 1, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 12 },
  userBubble: { borderWidth: 0 },
  messageText: { fontSize: 15, lineHeight: 22 },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 36, paddingVertical: 13 },
  typingDots: { height: 16, flexDirection: 'row', alignItems: 'center', gap: 4 },
  typingDot: { width: 6, height: 6, borderRadius: 3 },
  typingText: { fontSize: 13 },
  composerArea: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingHorizontal: 14 },
  modeList: { gap: 8, paddingBottom: 10 },
  modeChip: { height: 34, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderWidth: 1, borderRadius: 99 },
  modeLabel: { fontSize: 12, fontWeight: '600' },
  errorRow: { marginBottom: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17 },
  composer: { minHeight: 54, borderWidth: 1, borderRadius: 21, flexDirection: 'row', alignItems: 'flex-end', padding: 7, gap: 7 },
  input: { flex: 1, minHeight: 38, maxHeight: 118, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 9, fontSize: 15, lineHeight: 20 },
  sendButton: { width: 39, height: 39, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  sendGradient: { width: 39, height: 39, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  disclaimer: { alignSelf: 'center', fontSize: 10, paddingTop: 8, paddingBottom: 1 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(5, 15, 10, 0.42)' },
  historySheet: { maxHeight: '82%', minHeight: 320, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20 },
  sheetHandleRow: { alignItems: 'center', paddingTop: 10, paddingBottom: 18 },
  sheetHandle: { width: 38, height: 4, borderRadius: 99 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 17 },
  historyTitle: { fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  historySubtitle: { fontSize: 12, marginTop: 4 },
  newChatButton: { height: 47, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 11 },
  newChatText: { fontSize: 14, fontWeight: '600' },
  historyEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 30 },
  historyEmptyText: { fontSize: 13 },
  historyList: { paddingBottom: 16 },
  historyItem: { minHeight: 67, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  historyItemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 },
  historyItemIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  historyItemCopy: { flex: 1, gap: 4 },
  historyItemTitle: { fontSize: 14, fontWeight: '600' },
  historyItemDate: { fontSize: 11 },
  deleteButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
});
