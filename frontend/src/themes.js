// Colour themes, kept on this device. Turquoise is Seenit's own colour and also written in theme.css.
// deep, main, light: the logo and the bars; main and light are also text on dark. fill: behind white text.
export const THEMES = [
  { id: 'turquoise', name: 'Turquoise', deep: '#14B8A6', main: '#2DD4BF', light: '#5EEAD4', fill: '#0F766E', fill2: '#0B7A75' },
  { id: 'pink', name: 'Pink', deep: '#EC2F7B', main: '#FF6FA3', light: '#FF9CC0', fill: '#D61F61', fill2: '#C2185B' },
  { id: 'sunset', name: 'Pink & orange', deep: '#FF3D8F', main: '#FF7F6B', light: '#FFA23A', fill: '#D61F61', fill2: '#CC4A00' },
  { id: 'navy', name: 'Navy', deep: '#3457D5', main: '#8AA4FF', light: '#B3C3FF', fill: '#1E3A8A', fill2: '#2A4BB0' },
  { id: 'blue', name: 'Blue', deep: '#1D8CF0', main: '#4DA8FF', light: '#8CC8FF', fill: '#0B63B5', fill2: '#0A6CBD' },
  { id: 'purple', name: 'Purple', deep: '#9146E8', main: '#B98AFF', light: '#D3B5FF', fill: '#7430C9', fill2: '#8038D6' },
  { id: 'green', name: 'Green', deep: '#1FA855', main: '#3FCF78', light: '#7BE5A5', fill: '#177A3E', fill2: '#1A7F37' },
  { id: 'orange', name: 'Orange', deep: '#F0741A', main: '#FF9A3D', light: '#FFBF80', fill: '#B84A00', fill2: '#C24E00' },
  { id: 'red', name: 'Red', deep: '#E5342B', main: '#FF766E', light: '#FFA39D', fill: '#C4261D', fill2: '#D12B21' },
  { id: 'sky', name: 'Light blue', deep: '#6CC5F5', main: '#9ADAFF', light: '#C9ECFF', fill: '#2F7396', fill2: '#37789C' },
  { id: 'lilac', name: 'Lilac', deep: '#B79AE8', main: '#D0B8FA', light: '#E6D8FF', fill: '#7A5CAD', fill2: '#8263B5' },
  { id: 'rose', name: 'Light pink', deep: '#F5A3C0', main: '#FFC2D6', light: '#FFDFEA', fill: '#A84E72', fill2: '#AD5277' },
  { id: 'mint', name: 'Mint', deep: '#86DDB4', main: '#B0F0D0', light: '#D6FAE8', fill: '#357A5C', fill2: '#377C5E' },
  { id: 'peach', name: 'Peach', deep: '#FFA585', main: '#FFC4AD', light: '#FFE0D3', fill: '#A8553A', fill2: '#AD593D' },
  { id: 'gold', name: 'Gold', deep: '#D9A514', main: '#F2C94C', light: '#FFE08A', fill: '#8A6500', fill2: '#8F6A05' },
]
const KEY = 'seenit_theme'

export function currentTheme() {
  const id = localStorage.getItem(KEY)
  return THEMES.find((t) => t.id === id) || THEMES[0]
}

export function applyTheme(theme = currentTheme()) {
  const { style } = document.documentElement
  for (const part of ['deep', 'main', 'light', 'fill', 'fill2']) style.setProperty(`--theme-${part}`, theme[part])
}

export function chooseTheme(theme) {
  localStorage.setItem(KEY, theme.id)
  applyTheme(theme)
}
