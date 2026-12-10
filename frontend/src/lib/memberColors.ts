const memberPalette = [
  { name: 'cobalt', dot: 'bg-[#4c6fb2] dark:bg-[#92b1ee]', tint: 'bg-[#e9effb] dark:bg-[#1f2c45]' },
  { name: 'emerald', dot: 'bg-[#447865] dark:bg-[#7ac2a0]', tint: 'bg-[#e5f2eb] dark:bg-[#1d362e]' },
  { name: 'violet', dot: 'bg-[#7e609e] dark:bg-[#b49bdb]', tint: 'bg-[#f0eaf7] dark:bg-[#302642]' },
  { name: 'amber', dot: 'bg-[#956b40] dark:bg-[#d2a775]', tint: 'bg-[#f5edde] dark:bg-[#3a2c22]' },
  { name: 'cyan', dot: 'bg-[#417584] dark:bg-[#79bec9]', tint: 'bg-[#e5f1f4] dark:bg-[#1c343c]' },
  { name: 'rose', dot: 'bg-[#a15e75] dark:bg-[#d79ab0]', tint: 'bg-[#f6e9ee] dark:bg-[#392632]' },
] as const;

export function memberColor(memberId: number) {
  return memberPalette[((memberId % memberPalette.length) + memberPalette.length) % memberPalette.length];
}
