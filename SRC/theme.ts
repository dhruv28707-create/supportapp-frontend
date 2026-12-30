export const colors = {
  primary: "#C8702A",
  primaryDark: "#A85A1E",
  primaryDarker: "#8A4A18",
  primarySoft: "#F0DCC8",
  primarySofter: "#F7EAD9",
  onPrimary: "#FFF8F0",
  onPrimaryMuted: "#F5D9B8",

  background: "#FDF6EC",
  surface: "#FFF8F0",
  surfaceAlt: "#FFF3E8",

  text: "#3D2000",
  textMuted: "#B0937A",
  textSubtle: "#9E7C63",
  textFaint: "#C0A080",

  border: "#F0DCC8",
  borderStrong: "#E8D0B8",

  danger: "#D32F2F",
  dangerDark: "#C53030",
  dangerBg: "#FFF0F0",
  dangerBorder: "#FFCDD2",
  success: "#2E7D32",
  overlay: "rgba(61,32,0,0.45)",
  scrim: "rgba(0,0,0,0.45)",
  onDark: "#FFFFFF",
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 12,
  xl: 14,
  xxl: 16,
  sheet: 20,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const shadow = {
  soft: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  card: {
    shadowColor: "#7A4A1A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  press: {
    shadowColor: "#C8702A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
} as const;

export const typography = {
  hero: 32,
  title: 24,
  heading: 22,
  subsection: 20,
  body: 15,
  label: 13,
  caption: 12,
} as const;

export const theme = { colors, radius, spacing, shadow, typography };
export default theme;

function companion(accent: string, tint: string, ink: string, action = accent, onAccent = "#FFFFFF") {
  return { headerBg: accent, safeBg: accent, headerText: onAccent, headerSub: onAccent,
    aiBubbleBg: tint, aiBubbleText: ink, avatarBg: accent + "33", inputBorder: action,
    sendBtn: action, typingColor: action };
}

export const companionThemes: Record<string, ReturnType<typeof companion>> = {
  Father: companion("#4682B4", "#EAF3FB", "#173C5B", "#305F87", "#07121A"),
  Mother: companion("#EC008C", "#FFEBF6", "#65003D", "#A00060", "#19000C"),
  Brother: companion("#00FF7F", "#E4FFF1", "#004426", "#007341", "#00351C"),
  Sister: companion("#AF088F", "#FCEBFA", "#59094B"),
  "Best Friend": companion("#EE9A4D", "#FFF1E2", "#602B09", "#984407", "#482000"),
  Mentor: companion("#99191E", "#FDEDEC", "#601115"),
  Guide: companion("#735351", "#F7EEEB", "#482C2B"),
  Stranger: companion("#483C32", "#F3EFEB", "#392C22"),
};
companionThemes.Guide_spiritual = companionThemes.Guide;
companionThemes.Guide_humanity = companionThemes.Guide;
