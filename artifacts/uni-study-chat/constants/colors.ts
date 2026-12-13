/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    text: '#102722',
    tint: '#216655',
    background: '#F5F6F0',
    foreground: '#102722',
    card: '#FFFFFF',
    cardForeground: '#102722',
    primary: '#216655',
    primaryForeground: '#FFFFFF',
    secondary: '#E9EEE7',
    secondaryForeground: '#25443A',
    muted: '#E9EEE7',
    mutedForeground: '#68746C',
    accent: '#E4F0BD',
    accentForeground: '#294338',
    destructive: '#B3443F',
    destructiveForeground: '#FFFFFF',
    border: '#DDE3D9',
    input: '#DDE3D9',
  },
  dark: {
    text: '#EDF5EE',
    tint: '#A7D1A6',
    background: '#101B17',
    foreground: '#EDF5EE',
    card: '#182722',
    cardForeground: '#EDF5EE',
    primary: '#6CC6A5',
    primaryForeground: '#102722',
    secondary: '#24352E',
    secondaryForeground: '#DCE9DF',
    muted: '#24352E',
    mutedForeground: '#A0B0A5',
    accent: '#394A29',
    accentForeground: '#E4F0BD',
    destructive: '#F17A72',
    destructiveForeground: '#24110F',
    border: '#304139',
    input: '#304139',
  },
  radius: 16,
};

export default colors;
