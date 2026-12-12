require('dotenv').config();
const {
  Client, GatewayIntentBits, Partials, ChannelType, PermissionFlagsBits, EmbedBuilder, AttachmentBuilder,
} = require('discord.js');
const cfg = require('./config');
const store = require('./store');
const E = require('./embeds');

if (!process.env.DISCORD_TOKEN) { console.error('Missing DISCORD_TOKEN'); process.exit(1); }

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel, Partials.Message],
});

const pending = new Map(); // userId -> timestamp of the Yes/No prompt
const PROMPT_TTL = 5 * 60 * 1000;
const pad = n => String(n).padStart(4, '0');
// reactions use the custom FZ emojis; fall back to unicode if Discord refuses them
const react = (m, e) => m.react(e).catch(() => m.react(e.includes('FZ_Tick') ? '\u2705' : '\u274c').catch(() => {}));

client.once('ready', () => console.log(`FlyZenith helpline online as ${client.user.tag}`));

// ------------------------------------------------------------------ messages
client.on('messageCreate', async message => {
  try {
    if (message.author.bot) return;
    if (!message.guild) return handleDM(message);
    if (message.guild.id !== cfg.guildId) return;
    const ticket = store.getByChannel(message.channel.id);
    if (ticket) return handleStaff(message, ticket);
  } catch (e) { console.error('messageCreate error:', e); }
});

async function handleDM(message) {
  const user = message.author;
  const ticket = store.getByUser(user.id);

  if (!ticket) {
    const last = pending.get(user.id);
    if (last && Date.now() - last < PROMPT_TTL) return; // prompt already waiting
    pending.set(user.id, Date.now());
    return user.send(E.almostConnected()).catch(() => pending.delete(user.id));
  }

  const channel = await client.channels.fetch(ticket.channelId).catch(() => null);
  if (!channel) { // channel was deleted manually
    store.closeTicket(ticket);
    pending.set(user.id, Date.now());
    return user.send(E.almostConnected()).catch(() => {});
  }
  await channel.send(E.userRelay(user, message.content, [...message.attachments.values()]));
  react(message, '<:FZ_Tick:1579932917478465757>');
}

// ------------------------------------------------------------------ staff commands
const COMMANDS = ['claim', 'reply', 'snippet', 'snippets', 'hold', 'close'];
const RESERVED = [...COMMANDS, 'list', 'add', 'edit', 'delete', 'send']; // not allowed as snippet names

async function handleStaff(message, ticket) {
  const m = /^\.([\w-]+)\s*([\s\S]*)$/.exec(message.content.trim());
  if (!m) return; // normal message = internal chat
  const cmd = m[1].toLowerCase();
  const args = m[2].trim();
  // ".name" alone sends the snippet called "name"; unknown ".words" stay internal
  let snippetName = null;
  if (!COMMANDS.includes(cmd)) {
    if (!store.snippets.get(cmd)) return;
    snippetName = cmd;
  }

  if (!message.member?.roles.cache.has(cfg.staffRoleId)) {
    return message.reply({ content: '<:FZ_Cross:1579932786414845973> Only staff can use ticket commands.' }).catch(() => {});
  }

  if (snippetName) return doReply(message, ticket, fillSnippet(store.snippets.get(snippetName).content, ticket));
  if (cmd === 'claim') return claim(message, ticket);
  if (cmd === 'reply') return doReply(message, ticket, args);
  if (cmd === 'hold') return hold(message, ticket);
  if (cmd === 'close') return closeTicket(message, ticket, args);
  if (cmd === 'snippet') return snippetCmd(message, ticket, args);
  if (cmd === 'snippets') return snippetList(message);
}

async function sendToUser(ticket, payload, channel, sentBy) {
  try {
    const user = await client.users.fetch(ticket.userId);
    await user.send(payload);
  } catch {
    channel.send('\u26a0\ufe0f Could not DM the member (DMs closed or they left). Message not delivered.').catch(() => {});
    return false;
  }
  // preview: show staff exactly what the member just received in their DM
  if (sentBy && payload.embeds) {
    const note = payload.files?.length ? ` (+${payload.files.length} attachment${payload.files.length > 1 ? 's' : ''})` : '';
    channel.send({
      content: `-# Preview of what the member received - sent by ${sentBy}${note}`,
      embeds: payload.embeds,
    }).catch(() => {});
  }
  return true;
}

async function claim(message, ticket, silent = false) {
  if (ticket.claimedBy && ticket.claimedBy !== message.author.id) {
    return message.reply(`<:FZ_Cross:1579932786414845973> Already claimed by <@${ticket.claimedBy}>.`).catch(() => {});
  }
  if (ticket.claimedBy === message.author.id) return message.reply('You already claimed this ticket.').catch(() => {});
  ticket.claimedBy = message.author.id;
  store.update(ticket);
  const ok = await sendToUser(ticket, E.connected(ticket.username), message.channel, message.author.username);
  if (!silent) {
    await message.channel.send({ embeds: [E.base().setDescription(`<:FZ_Tick:1579932917478465757> Ticket claimed by <@${message.author.id}>. The member has been notified.`)] });
    react(message, '<:FZ_Tick:1579932917478465757>');
  }
  return ok;
}

async function doReply(message, ticket, text) {
  const files = [...message.attachments.values()].map(a => a.url);
  if (!text && !files.length) return message.reply('Usage: `.reply <message>`').catch(() => {});
  if (!ticket.claimedBy) await claim(message, ticket, true); // auto-claim on first reply
  if (ticket.onHold) { ticket.onHold = false; store.update(ticket); }
  const payload = E.agentReply(text);
  if (files.length) payload.files = files;
  const ok = await sendToUser(ticket, payload, message.channel, message.author.username);
  react(message, ok ? '<:FZ_Tick:1579932917478465757>' : '<:FZ_Cross:1579932786414845973>');
}

async function hold(message, ticket) {
  ticket.onHold = true;
  store.update(ticket);
  const ok = await sendToUser(ticket, E.hold(), message.channel, message.author.username);
  react(message, ok ? '<:FZ_Tick:1579932917478465757>' : '<:FZ_Cross:1579932786414845973>');
}

function fillSnippet(text, ticket) {
  return text
    .replace(/\{user\}/gi, ticket.username)
    .replace(/\{ticket\}/gi, `#${pad(ticket.id)}`)
    .replace(/\{agent\}/gi, cfg.agentName)
    .replace(/\{brand\}/gi, cfg.brand);
}

async function snippetList(message) {
  const all = store.snippets.all();
  const names = Object.keys(all).sort();
  if (!names.length) {
    return message.channel.send({ embeds: [E.base().setTitle('Snippets').setDescription('No snippets yet. Add one with `.snippet add <name> <text>`.')] });
  }
  const chunks = [];
  let cur = '';
  for (const n of names) {
    let text = all[n].content;
    if (text.length > 900) text = text.slice(0, 900) + '...';
    const block = `**\`${n}\`**\n${text}\n\n`;
    if ((cur + block).length > 3800) { chunks.push(cur); cur = ''; }
    cur += block;
  }
  chunks.push(cur);
  for (let i = 0; i < chunks.length; i++) {
    await message.channel.send({ embeds: [E.base()
      .setTitle(i === 0 ? `Snippets (${names.length})` : 'Snippets (continued)')
      .setDescription(chunks[i])] });
  }
}

async function snippetCmd(message, ticket, args) {
  const nameOk = n => /^[a-z0-9_-]{1,32}$/.test(n);
  const [first, ...restArr] = args.split(/\s+/);
  const sub = (first || '').toLowerCase();

  if (!sub || sub === 'list') {
    const names = Object.keys(store.snippets.all()).sort();
    return message.channel.send({ embeds: [E.base().setTitle('Snippets').setDescription(
      names.length ? names.map(n => `• \`${n}\``).join('\n') : 'No snippets yet. Add one with `.snippet add <name> <text>`.')] });
  }

  if (['add', 'edit', 'delete'].includes(sub)) {
    const name = (restArr[0] || '').toLowerCase();
    if (!nameOk(name)) return message.reply('Snippet names: 1-32 chars, letters/numbers/`-`/`_`, no spaces.').catch(() => {});
    if (sub === 'delete') {
      return message.reply(store.snippets.del(name) ? `🗑️ Deleted \`${name}\`.` : `<:FZ_Cross:1579932786414845973> No snippet named \`${name}\`.`).catch(() => {});
    }
    if (sub !== 'delete' && RESERVED.includes(name)) return message.reply(`\`${name}\` is a command word and can't be a snippet name. Pick another.`).catch(() => {});
    const body = args.replace(/^\S+\s+\S+\s*/, '').trim();
    if (!body) return message.reply(`Usage: \`.snippet ${sub} <name> <text>\``).catch(() => {});
    const exists = !!store.snippets.get(name);
    if (sub === 'add' && exists) return message.reply(`<:FZ_Cross:1579932786414845973> \`${name}\` already exists. Use \`.snippet edit\`.`).catch(() => {});
    if (sub === 'edit' && !exists) return message.reply(`<:FZ_Cross:1579932786414845973> No snippet named \`${name}\`.`).catch(() => {});
    store.snippets.set(name, body, message.author.id);
    return message.reply(`<:FZ_Tick:1579932917478465757> Snippet \`${name}\` ${sub === 'add' ? 'added' : 'updated'}.\nPlaceholders: \`{user}\` \`{ticket}\` \`{agent}\` \`{brand}\``).catch(() => {});
  }

  // send: ".snippet send name" or ".snippet name"
  const name = (sub === 'send' ? restArr[0] || '' : sub).toLowerCase();
  const snip = store.snippets.get(name);
  if (!snip) return message.reply(`<:FZ_Cross:1579932786414845973> No snippet named \`${name}\`. Try \`.snippet list\`.`).catch(() => {});
  return doReply(message, ticket, fillSnippet(snip.content, ticket));
}

// ------------------------------------------------------------------ closing
async function buildTranscript(channel) {
  let all = [], before;
  for (let i = 0; i < 20; i++) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (!batch.size) break;
    all.push(...batch.values());
    before = batch.last().id;
  }
  all.reverse();
  return all.map(msg => {
    const t = new Date(msg.createdTimestamp).toISOString();
    const emb = msg.embeds[0];
    const who = emb?.author?.name || msg.author.username;
    const text = [msg.content, emb?.description, ...(emb?.fields || []).map(f => `${f.name}: ${f.value}`)].filter(Boolean).join(' | ');
    const att = msg.attachments.size ? ` [attachments: ${[...msg.attachments.values()].map(a => a.url).join(', ')}]` : '';
    return `[${t}] ${who}: ${text}${att}`;
  }).join('\n');
}

async function closeTicket(message, ticket, reason) {
  const channel = message.channel;
  ticket.closedBy = message.author.id;
  ticket.closedAt = Date.now();
  ticket.reason = reason || null;

  await channel.send({ embeds: [E.base().setDescription(`🔒 Closing ticket #${pad(ticket.id)}. Transcript is being saved; this channel will be deleted shortly.`)] });
  await sendToUser(ticket, { ...E.disconnected(), components: [E.ratingMenu(ticket.id)] }, channel);

  let transcript = '';
  try { transcript = await buildTranscript(channel); } catch (e) { console.error('transcript failed', e); }

  const log = await client.channels.fetch(cfg.logChannelId).catch(() => null);
  if (log) {
    const embed = E.base().setTitle(`Ticket #${pad(ticket.id)} closed - ${ticket.deptLabel}`).addFields(
      { name: 'Member', value: `<@${ticket.userId}> (${ticket.username})`, inline: true },
      { name: 'Claimed by', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Nobody', inline: true },
      { name: 'Closed by', value: `<@${ticket.closedBy}>`, inline: true },
      { name: 'Opened', value: `<t:${Math.floor(ticket.createdAt / 1000)}:f>`, inline: true },
      { name: 'Closed', value: `<t:${Math.floor(ticket.closedAt / 1000)}:f>`, inline: true },
      { name: 'Reason', value: ticket.reason || 'No reason given', inline: false },
      { name: 'Rating', value: 'Awaiting rating...', inline: false },
    );
    const file = new AttachmentBuilder(Buffer.from(transcript || 'No messages.', 'utf8'), { name: `ticket-${pad(ticket.id)}-transcript.txt` });
    const sent = await log.send({ embeds: [embed], files: [file] }).catch(e => { console.error('log failed', e); return null; });
    if (sent) { ticket.logMessageId = sent.id; }
  } else {
    console.error('Log channel not found / no access:', cfg.logChannelId);
  }

  store.closeTicket(ticket);
  pending.delete(ticket.userId);
  setTimeout(() => channel.delete('Ticket closed').catch(() => {}), cfg.closeDelayMs);
}

// ------------------------------------------------------------------ interactions
client.on('interactionCreate', async i => {
  try {
    if (i.isButton()) {
      if (i.customId === 'fz:yes') return i.update(E.chooseDepartment());
      if (i.customId === 'fz:no') { pending.delete(i.user.id); return i.update(E.cancelled()); }
    }
    if (i.isStringSelectMenu()) {
      if (i.customId === 'fz:dept') return createTicket(i);
      if (i.customId.startsWith('fz:rate:')) return rate(i);
    }
  } catch (e) {
    console.error('interaction error:', e);
    if (!i.replied && !i.deferred) i.reply({ content: 'Something went wrong. Please try again.', ephemeral: true }).catch(() => {});
  }
});

async function createTicket(i) {
  await i.deferUpdate();
  pending.delete(i.user.id);
  if (store.getByUser(i.user.id)) {
    return i.editReply({ embeds: [E.base().setDescription('You already have an open ticket. Just type here and we will receive it.')], components: [] });
  }
  const dept = cfg.departments.find(d => d.value === i.values[0]) || cfg.departments[3];
  const guild = await client.guilds.fetch(cfg.guildId);
  const id = store.nextId();
  const channel = await guild.channels.create({
    name: `ticket-${pad(id)}-${dept.short}`,
    type: ChannelType.GuildText,
    parent: cfg.categoryId,
    topic: `FlyZenith ticket #${pad(id)} | ${i.user.username} (${i.user.id}) | ${dept.label}`,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: cfg.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
      { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.AddReactions, PermissionFlagsBits.ManageChannels] },
    ],
  });
  const ticket = {
    id, channelId: channel.id, userId: i.user.id, username: i.user.username,
    dept: dept.value, deptLabel: dept.label, claimedBy: null, onHold: false, createdAt: Date.now(),
  };
  store.addTicket(ticket);
  await channel.send(E.staffIntro(i.user, ticket, dept.label));
  await i.editReply(E.ticketCreated(ticket, dept.label));
}

async function rate(i) {
  const id = Number(i.customId.split(':')[2]);
  const t = store.getClosed(id);
  const r = cfg.ratings.find(x => x.value === i.values[0]);
  if (!t || !r) return i.update({ components: [] });
  t.rating = r.stars;
  store.updateClosed(t);
  await i.update(E.ratingThanks(r.stars));
  if (t.logMessageId) {
    const log = await client.channels.fetch(cfg.logChannelId).catch(() => null);
    const msg = await log?.messages.fetch(t.logMessageId).catch(() => null);
    if (msg?.embeds[0]) {
      const emb = EmbedBuilder.from(msg.embeds[0]);
      const fields = emb.data.fields.map(f => f.name === 'Rating' ? { ...f, value: `${'⭐'.repeat(r.stars)} (${r.stars}/5) - ${r.label}` } : f);
      emb.setFields(fields);
      msg.edit({ embeds: [emb] }).catch(() => {});
    }
  }
}

process.on('unhandledRejection', e => console.error('unhandledRejection', e));
client.login(process.env.DISCORD_TOKEN);
