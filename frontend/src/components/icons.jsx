// One icon family: 24px grid, 2px stroke, current text colour. Always decorative; the control has the label.
function Icon({ size = 20, fill = 'none', children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const HomeIcon = () => <Icon size={24}><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></Icon>
export const FriendsIcon = () => (
  <Icon size={24}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 5a3.5 3.5 0 010 6.5M18 14.5c2 .8 3.200 2.700 3.5 5.5" /></Icon>
)
export const MessageIcon = ({ size = 24 }) => <Icon size={size}><path d="M4 5h16v11H9l-5 4z" /></Icon>
export const ListIcon = () => <Icon size={24}><path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01" /></Icon>
export const PersonIcon = () => <Icon size={24}><circle cx="12" cy="8" r="4" /><path d="M4 21c.7-4.5 3.700-7 8-7s7.300 2.5 8 7" /></Icon>
export const HeartIcon = ({ filled }) => (
  <Icon fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0112 7a4.5 4.5 0 019 1.5c0 3-2 6.5-9 11.5z" />
  </Icon>
)
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>
export const SendIcon = () => <Icon><path d="M4 12l16-8-6 16-3-6z" /></Icon>
export const ChevronIcon = ({ open }) => <Icon>{open ? <path d="M6 9l6 6 6-6" /> : <path d="M9 6l6 6-6 6" />}</Icon>
