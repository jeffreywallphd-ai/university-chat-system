import 'dotenv/config';
import {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';
import { Octokit } from '@octokit/rest';
import { readFile, writeFile, rename } from 'node:fs/promises';

// ---------- Config ----------
const {
  DISCORD_TOKEN,
  GITHUB_TOKEN,
  GUILD_ID,
  TARGET_ROLE_ID,
  GITHUB_OWNER,
  GITHUB_REPO,
} = process.env;
// 'push' = read + write (pull, push branches, open and merge PRs). Use 'pull' for read-only.
const PERMISSION = process.env.GITHUB_PERMISSION || 'push';

for (const [name, value] of Object.entries({
  DISCORD_TOKEN, GITHUB_TOKEN, GUILD_ID, TARGET_ROLE_ID, GITHUB_OWNER, GITHUB_REPO,
})) {
  if (!value) {
    console.error(`Missing ${name} in .env`);
    process.exit(1);
  }
}

const repoRef = { owner: GITHUB_OWNER, repo: GITHUB_REPO };
const octokit = new Octokit({ auth: GITHUB_TOKEN });

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  partials: [Partials.GuildMember],
});

// ---------- Storage (links.json) ----------
// { "<discordId>": { "github": "login", "managed": true|false } }
// "managed" = the bot invited this person, so the bot is allowed to remove them later.
// People who already had access some other way are never removed by the bot.
const DB_FILE = new URL('./links.json', import.meta.url);
const DB_TMP = new URL('./links.json.tmp', import.meta.url);
let links = {};
try {
  links = JSON.parse(await readFile(DB_FILE, 'utf8'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

let saveChain = Promise.resolve();
function save() {
  saveChain = saveChain.then(async () => {
    await writeFile(DB_TMP, JSON.stringify(links, null, 2));
    await rename(DB_TMP, DB_FILE);
  });
  return saveChain;
}

// Run tasks for the same user one at a time so rapid role changes can't race.
const queues = new Map();
function serialize(id, task) {
  const next = (queues.get(id) ?? Promise.resolve())
    .then(task)
    .catch((err) => console.error(`[${id}]`, err.message));
  queues.set(id, next);
  return next;
}

// ---------- GitHub actions ----------
async function grantAccess(member) {
  const entry = links[member.id];
  if (!entry || entry.managed) return;

  const res = await octokit.rest.repos.addCollaborator({
    ...repoRef,
    username: entry.github,
    permission: PERMISSION,
  });

  if (res.status === 201) {
    entry.managed = true;
    await save();
    console.log(`Invited ${entry.github} (${member.user.tag})`);
    await member
      .send(
        `You've been invited to **${GITHUB_OWNER}/${GITHUB_REPO}** as **${entry.github}**. ` +
          `Accept the invite at https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/invitations ` +
          `(or check your GitHub email).`
      )
      .catch(() => {}); // DMs may be closed
  } else {
    // 204: already a collaborator. Leave it alone and don't mark it as bot-managed.
    console.log(`${entry.github} already has access; not managed by bot.`);
  }
}

async function revokeAccess(discordId) {
  const entry = links[discordId];
  if (!entry?.managed) return;

  try {
    await octokit.rest.repos.removeCollaborator({ ...repoRef, username: entry.github });
  } catch (err) {
    if (err.status !== 404) throw err;
  }

  // Also cancel an invite that was never accepted.
  const invites = await octokit.paginate(octokit.rest.repos.listInvitations, {
    ...repoRef,
    per_page: 100,
  });
  for (const invite of invites) {
    if (invite.invitee?.login.toLowerCase() === entry.github.toLowerCase()) {
      await octokit.rest.repos.deleteInvitation({ ...repoRef, invitation_id: invite.id });
    }
  }

  entry.managed = false;
  await save();
  console.log(`Revoked access for ${entry.github}`);
}

// Makes GitHub match the member's current roles. Safe to call repeatedly.
function syncMember(member, { notifyIfUnlinked = false } = {}) {
  return serialize(member.id, async () => {
    if (member.roles.cache.has(TARGET_ROLE_ID)) {
      if (!links[member.id]) {
        if (notifyIfUnlinked) {
          await member
            .send('You now have repo access eligibility! Run `/link github_username:<yourname>` in the server to get your GitHub invite.')
            .catch(() => {});
        }
        return;
      }
      await grantAccess(member);
    } else {
      await revokeAccess(member.id);
    }
  });
}

// ---------- Discord events ----------
client.once(Events.ClientReady, async () => {
  console.log(`Logged in as ${client.user.tag}`);

  const guild = await client.guilds.fetch(GUILD_ID);
  await guild.commands.set([
    new SlashCommandBuilder()
      .setName('link')
      .setDescription('Link your GitHub account to get repo access')
      .addStringOption((o) =>
        o.setName('github_username').setDescription('Your GitHub username').setRequired(true)
      )
      .toJSON(),
  ]);

  // Reconcile on startup, in case roles changed while the bot was offline.
  await guild.members.fetch();
  for (const discordId of Object.keys(links)) {
    const member = guild.members.cache.get(discordId);
    if (member) await syncMember(member);
    else await serialize(discordId, () => revokeAccess(discordId)); // left the server
  }
});

client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
  // oldMember may be partial, so we never rely on it for the access decision;
  // it is only used to avoid sending the "please /link" DM on unrelated updates.
  const justGained =
    !oldMember.partial &&
    !oldMember.roles.cache.has(TARGET_ROLE_ID) &&
    newMember.roles.cache.has(TARGET_ROLE_ID);
  syncMember(newMember, { notifyIfUnlinked: justGained });
});

client.on(Events.GuildMemberRemove, (member) => {
  serialize(member.id, () => revokeAccess(member.id));
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'link') return;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const input = interaction.options.getString('github_username', true).trim().replace(/^@/, '');
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(input)) {
    return interaction.editReply("That doesn't look like a valid GitHub username.");
  }

  let ghUser;
  try {
    ({ data: ghUser } = await octokit.rest.users.getByUsername({ username: input }));
  } catch (err) {
    if (err.status === 404) return interaction.editReply(`GitHub user "${input}" doesn't exist.`);
    console.error(err);
    return interaction.editReply('Could not reach GitHub. Try again in a minute.');
  }

  const login = ghUser.login;
  const takenBy = Object.entries(links).find(
    ([id, e]) => id !== interaction.user.id && e.github.toLowerCase() === login.toLowerCase()
  );
  if (takenBy) {
    return interaction.editReply('That GitHub account is already linked to another Discord user.');
  }

  await serialize(interaction.user.id, async () => {
    // Re-linking to a different account: remove access from the old one first.
    if (links[interaction.user.id] && links[interaction.user.id].github.toLowerCase() !== login.toLowerCase()) {
      await revokeAccess(interaction.user.id);
      delete links[interaction.user.id];
    }
    links[interaction.user.id] ??= { github: login, managed: false };
    await save();
  });

  const member = await interaction.guild.members.fetch(interaction.user.id);
  await syncMember(member);

  const hasRole = member.roles.cache.has(TARGET_ROLE_ID);
  await interaction.editReply(
    hasRole
      ? `Linked to **${login}**. A GitHub invite is on its way. Accept it at https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/invitations`
      : `Linked to **${login}**. You'll get an invite once you receive the required role.`
  );
});

client.login(DISCORD_TOKEN);
