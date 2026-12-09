// ---------- FlyZenith helpline configuration ----------
module.exports = {
  prefix: '.',

  guildId: '1522607630219087892',
  categoryId: '1549011680913133619',
  staffRoleId: '1579931727130918953',
  logChannelId: '1549011690551644291', // closed-ticket logs + ratings
  feedbackUrl: 'https://example.com/flyzenith-feedback', // TODO: put your feedback form link

  brand: 'FlyZenith',
  agentName: 'Zaayed, Customer Service Agent', // shown on EVERY staff reply
  color: 0x45464b,             // dark grey embed side color
  closeDelayMs: 8000,          // wait before deleting the channel after .close

  emoji: {
    yes: { id: '1579932917478465757', name: 'FZ_Tick' },
    no: { id: '1579932786414845973', name: 'FZ_Cross' },
    almost: '<a:FZboardingpassGIF:1542547759893053580>',
    created: '<a:FZloadingGIF:1532755104954847232>',
    connected: '<:FZassistant:1549452700037550211>',
    hold: '<:FZcheckin:1549453289635188746>',
    disconnected: '<:FZnetwork:1549444555424927755>',
    feedback: '<:FZheart:1549444586617831454>',
  },

  departments: [
    { value: 'hr', label: 'Human Resource', short: 'hr' },
    { value: 'operations', label: 'Operations', short: 'ops' },
    { value: 'pr', label: 'Public Relations', short: 'pr' },
    { value: 'other', label: 'Other', short: 'other' },
  ],

  ratings: [
    { value: '5', label: '5 Stars - Excellent', stars: 5 },
    { value: '4', label: '4 Stars - Good', stars: 4 },
    { value: '3', label: '3 Stars - Average', stars: 3 },
    { value: '2', label: '2 Stars - Poor', stars: 2 },
    { value: '1', label: '1 Star - Terrible', stars: 1 },
  ],
};
