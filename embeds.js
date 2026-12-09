const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');
const cfg = require('./config');

const base = () => new EmbedBuilder().setColor(cfg.color).setFooter({ text: `${cfg.brand} Helpline` }).setTimestamp();

// ----- Member-facing -----
function almostConnected() {
  return {
    embeds: [base()
      .setTitle(`${cfg.emoji.almost} Almost Connected`)
      .setDescription(
        `**Before proceeding**, please confirm that you would like to create a new support ticket with **${cfg.brand}**.\n` +
        `Our team is ready to assist you as soon as your request is submitted.`)],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('fz:yes').setStyle(ButtonStyle.Secondary).setEmoji(cfg.emoji.yes).setLabel('Yes'),
      new ButtonBuilder().setCustomId('fz:no').setStyle(ButtonStyle.Secondary).setEmoji(cfg.emoji.no).setLabel('No'),
    )],
  };
}

function chooseDepartment() {
  return {
    embeds: [base()
      .setTitle('Choose One')
      .setDescription('Please select the department that best matches your request from the dropdown below.')],
    components: [new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('fz:dept')
        .setPlaceholder('Select a department...')
        .addOptions(cfg.departments.map(d => ({ label: d.label, value: d.value }))),
    )],
  };
}

function cancelled() {
  return { embeds: [base().setTitle('Request Cancelled').setDescription('No ticket was created. Send us a message any time you need help.')], components: [] };
}

function ticketCreated(ticket, deptLabel) {
  return {
    embeds: [base()
      .setTitle(`${cfg.emoji.created} Ticket Created`)
      .setDescription(
        `Your ticket **#${String(ticket.id).padStart(4, '0')}** has been created for **${deptLabel}**.\n\n` +
        `A member of our team will claim it shortly. You can keep typing here and your messages will be passed on to them.`)],
    components: [],
  };
}

function connected(username) {
  return {
    embeds: [base()
      .setAuthor({ name: cfg.agentName })
      .setTitle(`${cfg.emoji.connected} Connected`)
      .setDescription(
        `**Hello ${username}.** You have been successfully connected to a customer service agent. ` +
        `Please hold briefly while they review your information and prepare to assist you. ` +
        `We appreciate your patience and look forward to resolving your inquiry promptly. ` +
        `Thank you for choosing ${cfg.brand}.\n\n` +
        `⚠️ If your concern requires **executive** or **technical** support, please be aware that processing may take **additional time** to ensure it is handled appropriately.`)],
  };
}

function hold() {
  return {
    embeds: [base()
      .setAuthor({ name: cfg.agentName })
      .setTitle(`${cfg.emoji.hold} Please Hold..`)
      .setDescription(
        `You have now been placed **on hold**. Your query has been received and is being carefully reviewed by our team. ` +
        `Thank you for your continued patience - we will respond as soon as we can.`)],
  };
}

function agentReply(text) {
  return { embeds: [base().setAuthor({ name: cfg.agentName }).setDescription(text || '​')] };
}

function disconnected() {
  return {
    embeds: [
      base()
        .setTitle(`${cfg.emoji.disconnected} Disconnected`)
        .setDescription(
          `**Thank you** for choosing ${cfg.brand}. It has been our pleasure to assist you, and we hope your experience was smooth and satisfactory. ` +
          `We look forward to welcoming you again soon and wish you safe and pleasant journeys ahead.\n\n` +
          `${cfg.emoji.feedback} **OPTIONAL FEEDBACK FORM**\n` +
          `Your feedback is **very important** to us as it helps improve our services. Kindly take a few moments to complete our feedback form. ` +
          `Thank you for helping us serve you better.\n[Press Me](${cfg.feedbackUrl})`),
      base()
        .setTitle('How did we do?')
        .setDescription(
          `Your support ticket has been resolved and closed. We would appreciate it if you could take a moment to rate the service you received using the dropdown menu below. ` +
          `For additional feedback regarding your assistance, please visit [this form](${cfg.feedbackUrl}).`),
    ],
  };
}

function ratingMenu(ticketId) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`fz:rate:${ticketId}`)
      .setPlaceholder('Select a rating for your support experience...')
      .addOptions(cfg.ratings.map(r => ({ label: r.label, value: r.value, emoji: '⭐' }))),
  );
}

function ratingThanks(stars) {
  return { embeds: [base().setTitle('Thank you!').setDescription(`You rated your experience **${'⭐'.repeat(stars)}** (${stars}/5). We appreciate your feedback.`)], components: [] };
}

// ----- Staff-facing -----
function staffIntro(user, ticket, deptLabel) {
  return {
    content: `<@&${cfg.staffRoleId}> new ticket`,
    embeds: [base()
      .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
      .setTitle(`Ticket #${String(ticket.id).padStart(4, '0')} - ${deptLabel}`)
      .addFields(
        { name: 'Member', value: `<@${user.id}> (${user.username})`, inline: true },
        { name: 'User ID', value: user.id, inline: true },
        { name: 'Commands', value: '`.claim` `.reply <msg>` `.snippet <name>` `.hold` `.close [reason]`\nMessages without the prefix stay internal.' },
      )],
  };
}

function userRelay(user, content, attachments) {
  const e = base().setAuthor({ name: user.username, iconURL: user.displayAvatarURL() }).setDescription(content || '​');
  if (attachments.length) e.addFields({ name: 'Attachments', value: attachments.map(a => a.url).join('\n').slice(0, 1000) });
  return { embeds: [e] };
}

module.exports = {
  almostConnected, chooseDepartment, cancelled, ticketCreated, connected, hold, agentReply,
  disconnected, ratingMenu, ratingThanks, staffIntro, userRelay, base,
};
