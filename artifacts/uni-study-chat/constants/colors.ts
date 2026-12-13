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
    text: '#30233F',
    tint: '#6848C7',
    background: '#FFF9F4',
    foreground: '#30233F',
    card: '#FFFFFF',
    cardForeground: '#30233F',
    primary: '#6848C7',
    primaryForeground: '#FFFFFF',
    secondary: '#F1ECFF',
    secondaryForeground: '#47366F',
    muted: '#F2EDF5',
    mutedForeground: '#746B7D',
    accent: '#F4E6FF',
    accentForeground: '#55378C',
    destructive: '#B3443F',
    destructiveForeground: '#FFFFFF',
    border: '#E8DFF0',
    input: '#E8DFF0',
    rainbowPink: '#C23E83',
    rainbowOrange: '#B95821',
    rainbowYellow: '#9C7511',
    rainbowGreen: '#177F68',
    rainbowBlue: '#276ACB',
    rainbowViolet: '#6947D1',
    rainbowPalePink: '#FFE5F0',
    rainbowPaleBlue: '#E3F1FF',
    rainbowPaleYellow: '#FFF0C2',
  },
  dark: {
    text: '#F7F1FC',
    tint: '#B8A4FF',
    background: '#17131F',
    foreground: '#F7F1FC',
    card: '#241D2D',
    cardForeground: '#F7F1FC',
    primary: '#B8A4FF',
    primaryForeground: '#261D3A',
    secondary: '#30283C',
    secondaryForeground: '#E7DFFF',
    muted: '#30283C',
    mutedForeground: '#B5AABD',
    accent: '#3C2D4E',
    accentForeground: '#E9D9FF',
    destructive: '#F17A72',
    destructiveForeground: '#24110F',
    border: '#40364D',
    input: '#40364D',
    rainbowPink: '#F09AC5',
    rainbowOrange: '#F5A776',
    rainbowYellow: '#F2D374',
    rainbowGreen: '#74D2B8',
    rainbowBlue: '#84B1FF',
    rainbowViolet: '#B8A4FF',
    rainbowPalePink: '#493044',
    rainbowPaleBlue: '#293750',
    rainbowPaleYellow: '#443B29',
  },
  radius: 16,
};

export default colors;
