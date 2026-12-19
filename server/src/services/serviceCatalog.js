/**
 * Built-in catalog of services that commonly appear on receipts and bank
 * statements. It powers merchant detection, category suggestions and name
 * cleanup for the discovery features (receipt scan, statement scan, Gmail).
 *
 * Aliases are matched case-insensitively on word boundaries. Domains are only
 * used for unambiguous sender domains (shared domains such as google.com are
 * intentionally omitted).
 */
const SERVICES = Object.freeze([
  // Cloud and hosting
  { key: 'aws', name: 'Amazon Web Services', vendor: 'Amazon Web Services', category: 'Cloud', aliases: ['amazon web services', 'aws'], domains: ['aws.amazon.com', 'amazonaws.com'] },
  { key: 'google-cloud', name: 'Google Cloud', vendor: 'Google', category: 'Cloud', aliases: ['google cloud platform', 'google cloud'] },
  { key: 'azure', name: 'Microsoft Azure', vendor: 'Microsoft', category: 'Cloud', aliases: ['microsoft azure'] },
  { key: 'digitalocean', name: 'DigitalOcean', vendor: 'DigitalOcean', category: 'Cloud', aliases: ['digitalocean'], domains: ['digitalocean.com'] },
  { key: 'vercel', name: 'Vercel', vendor: 'Vercel', category: 'Cloud', aliases: ['vercel'], domains: ['vercel.com'] },
  { key: 'netlify', name: 'Netlify', vendor: 'Netlify', category: 'Cloud', aliases: ['netlify'], domains: ['netlify.com'] },
  { key: 'cloudflare', name: 'Cloudflare', vendor: 'Cloudflare', category: 'Cloud', aliases: ['cloudflare'], domains: ['cloudflare.com'] },
  { key: 'supabase', name: 'Supabase', vendor: 'Supabase', category: 'Cloud', aliases: ['supabase'], domains: ['supabase.com', 'supabase.io'] },
  { key: 'heroku', name: 'Heroku', vendor: 'Salesforce', category: 'Cloud', aliases: ['heroku'], domains: ['heroku.com'] },
  { key: 'backblaze', name: 'Backblaze', vendor: 'Backblaze', category: 'Cloud', aliases: ['backblaze'], domains: ['backblaze.com'] },
  { key: 'mongodb-atlas', name: 'MongoDB Atlas', vendor: 'MongoDB', category: 'Cloud', aliases: ['mongodb atlas', 'mongodb.com'], domains: ['mongodb.com'] },
  { key: 'dropbox', name: 'Dropbox', vendor: 'Dropbox', category: 'Cloud', aliases: ['dropbox'], domains: ['dropbox.com'] },
  { key: 'google-one', name: 'Google One', vendor: 'Google', category: 'Cloud', aliases: ['google one', 'google storage'] },
  { key: 'icloud', name: 'iCloud+', vendor: 'Apple', category: 'Cloud', aliases: ['icloud+', 'icloud storage', 'icloud'] },

  // Developer tools
  { key: 'github', name: 'GitHub', vendor: 'GitHub', category: 'Dev Tools', aliases: ['github'], domains: ['github.com'] },
  { key: 'gitlab', name: 'GitLab', vendor: 'GitLab', category: 'Dev Tools', aliases: ['gitlab'], domains: ['gitlab.com'] },
  { key: 'bitbucket', name: 'Bitbucket', vendor: 'Atlassian', category: 'Dev Tools', aliases: ['bitbucket'], domains: ['bitbucket.org'] },
  { key: 'jetbrains', name: 'JetBrains', vendor: 'JetBrains', category: 'Dev Tools', aliases: ['jetbrains'], domains: ['jetbrains.com'] },
  { key: 'postman', name: 'Postman', vendor: 'Postman', category: 'Dev Tools', aliases: ['postman'], domains: ['postman.com'] },
  { key: 'docker', name: 'Docker', vendor: 'Docker', category: 'Dev Tools', aliases: ['docker'], domains: ['docker.com'] },
  { key: 'linear', name: 'Linear', vendor: 'Linear', category: 'Dev Tools', aliases: ['linear.app'], domains: ['linear.app'] },
  { key: 'atlassian', name: 'Atlassian', vendor: 'Atlassian', category: 'Dev Tools', aliases: ['atlassian', 'jira', 'confluence'], domains: ['atlassian.com', 'atlassian.net'] },
  { key: 'sentry', name: 'Sentry', vendor: 'Functional Software', category: 'Dev Tools', aliases: ['sentry.io', 'sentry'], domains: ['sentry.io'] },
  { key: 'datadog', name: 'Datadog', vendor: 'Datadog', category: 'Dev Tools', aliases: ['datadog'], domains: ['datadoghq.com', 'datadog.com'] },
  { key: 'new-relic', name: 'New Relic', vendor: 'New Relic', category: 'Dev Tools', aliases: ['new relic'], domains: ['newrelic.com'] },
  { key: 'openai', name: 'ChatGPT', vendor: 'OpenAI', category: 'Other', aliases: ['openai', 'chatgpt'], domains: ['openai.com'] },
  { key: 'anthropic', name: 'Claude', vendor: 'Anthropic', category: 'Other', aliases: ['anthropic', 'claude pro', 'claude max', 'claude team', 'claude'], domains: ['anthropic.com'] },
  { key: 'cursor', name: 'Cursor', vendor: 'Anysphere', category: 'Dev Tools', aliases: ['cursor.sh', 'cursor ai', 'cursor pro', 'cursor ide'], domains: ['cursor.sh', 'cursor.com'] },
  { key: 'replit', name: 'Replit', vendor: 'Replit', category: 'Dev Tools', aliases: ['replit'], domains: ['replit.com'] },

  // Design
  { key: 'figma', name: 'Figma', vendor: 'Figma', category: 'Design', aliases: ['figma'], domains: ['figma.com'] },
  { key: 'canva', name: 'Canva', vendor: 'Canva', category: 'Design', aliases: ['canva'], domains: ['canva.com'] },
  { key: 'adobe', name: 'Adobe Creative Cloud', vendor: 'Adobe', category: 'Design', aliases: ['adobe creative cloud', 'creative cloud', 'adobe'], domains: ['adobe.com'] },
  { key: 'sketch', name: 'Sketch', vendor: 'Sketch B.V.', category: 'Design', aliases: ['sketch app', 'sketch.com'], domains: ['sketch.com'] },
  { key: 'framer', name: 'Framer', vendor: 'Framer', category: 'Design', aliases: ['framer.com'], domains: ['framer.com'] },
  { key: 'webflow', name: 'Webflow', vendor: 'Webflow', category: 'Design', aliases: ['webflow'], domains: ['webflow.com'] },
  { key: 'miro', name: 'Miro', vendor: 'Miro', category: 'Design', aliases: ['miro'], domains: ['miro.com'] },

  // Communication and collaboration
  { key: 'slack', name: 'Slack', vendor: 'Slack', category: 'Communication', aliases: ['slack'], domains: ['slack.com'] },
  { key: 'zoom', name: 'Zoom', vendor: 'Zoom', category: 'Communication', aliases: ['zoom.us', 'zoom workplace', 'zoom video', 'zoom'], domains: ['zoom.us'] },
  { key: 'google-workspace', name: 'Google Workspace', vendor: 'Google', category: 'Communication', aliases: ['google workspace', 'g suite', 'gsuite'] },
  { key: 'microsoft-365', name: 'Microsoft 365', vendor: 'Microsoft', category: 'Communication', aliases: ['microsoft 365', 'office 365', 'microsoft office'] },
  { key: 'intercom', name: 'Intercom', vendor: 'Intercom', category: 'Communication', aliases: ['intercom'], domains: ['intercom.com', 'intercom.io'] },
  { key: 'twilio', name: 'Twilio', vendor: 'Twilio', category: 'Communication', aliases: ['twilio'], domains: ['twilio.com'] },
  { key: 'loom', name: 'Loom', vendor: 'Atlassian', category: 'Communication', aliases: ['loom.com'], domains: ['loom.com'] },
  { key: 'whatsapp-business', name: 'WhatsApp Business', vendor: 'Meta', category: 'Communication', aliases: ['whatsapp business'] },

  // Marketing
  { key: 'hubspot', name: 'HubSpot', vendor: 'HubSpot', category: 'Marketing', aliases: ['hubspot'], domains: ['hubspot.com'] },
  { key: 'mailchimp', name: 'Mailchimp', vendor: 'Intuit', category: 'Marketing', aliases: ['mailchimp'], domains: ['mailchimp.com'] },
  { key: 'buffer', name: 'Buffer', vendor: 'Buffer', category: 'Marketing', aliases: ['buffer.com'], domains: ['buffer.com'] },
  { key: 'hootsuite', name: 'Hootsuite', vendor: 'Hootsuite', category: 'Marketing', aliases: ['hootsuite'], domains: ['hootsuite.com'] },
  { key: 'semrush', name: 'Semrush', vendor: 'Semrush', category: 'Marketing', aliases: ['semrush'], domains: ['semrush.com'] },
  { key: 'ahrefs', name: 'Ahrefs', vendor: 'Ahrefs', category: 'Marketing', aliases: ['ahrefs'], domains: ['ahrefs.com'] },
  { key: 'mailerlite', name: 'MailerLite', vendor: 'MailerLite', category: 'Marketing', aliases: ['mailerlite'], domains: ['mailerlite.com'] },
  { key: 'convertkit', name: 'Kit', vendor: 'ConvertKit', category: 'Marketing', aliases: ['convertkit', 'kit.com'], domains: ['convertkit.com'] },
  { key: 'beehiiv', name: 'beehiiv', vendor: 'beehiiv', category: 'Marketing', aliases: ['beehiiv'], domains: ['beehiiv.com'] },

  // Analytics
  { key: 'mixpanel', name: 'Mixpanel', vendor: 'Mixpanel', category: 'Analytics', aliases: ['mixpanel'], domains: ['mixpanel.com'] },
  { key: 'amplitude', name: 'Amplitude', vendor: 'Amplitude', category: 'Analytics', aliases: ['amplitude'], domains: ['amplitude.com'] },
  { key: 'posthog', name: 'PostHog', vendor: 'PostHog', category: 'Analytics', aliases: ['posthog'], domains: ['posthog.com'] },
  { key: 'hotjar', name: 'Hotjar', vendor: 'Hotjar', category: 'Analytics', aliases: ['hotjar'], domains: ['hotjar.com'] },
  { key: 'plausible', name: 'Plausible Analytics', vendor: 'Plausible', category: 'Analytics', aliases: ['plausible analytics', 'plausible.io'], domains: ['plausible.io'] },
  { key: 'fathom', name: 'Fathom Analytics', vendor: 'Fathom', category: 'Analytics', aliases: ['fathom analytics', 'usefathom'], domains: ['usefathom.com'] },
  { key: 'segment', name: 'Twilio Segment', vendor: 'Twilio', category: 'Analytics', aliases: ['segment.io', 'twilio segment'], domains: ['segment.io', 'segment.com'] },
  { key: 'heap', name: 'Heap', vendor: 'Heap', category: 'Analytics', aliases: ['heap analytics', 'heapanalytics'], domains: ['heap.io'] },

  // Security
  { key: '1password', name: '1Password', vendor: 'AgileBits', category: 'Security', aliases: ['1password'], domains: ['1password.com', '1password.ca'] },
  { key: 'lastpass', name: 'LastPass', vendor: 'LastPass', category: 'Security', aliases: ['lastpass'], domains: ['lastpass.com'] },
  { key: 'bitwarden', name: 'Bitwarden', vendor: 'Bitwarden', category: 'Security', aliases: ['bitwarden'], domains: ['bitwarden.com'] },
  { key: 'dashlane', name: 'Dashlane', vendor: 'Dashlane', category: 'Security', aliases: ['dashlane'], domains: ['dashlane.com'] },
  { key: 'nordvpn', name: 'NordVPN', vendor: 'Nord Security', category: 'Security', aliases: ['nordvpn'], domains: ['nordvpn.com'] },
  { key: 'expressvpn', name: 'ExpressVPN', vendor: 'ExpressVPN', category: 'Security', aliases: ['expressvpn'], domains: ['expressvpn.com'] },
  { key: 'proton', name: 'Proton', vendor: 'Proton', category: 'Security', aliases: ['proton mail', 'proton vpn', 'proton unlimited', 'proton.me'], domains: ['proton.me', 'protonmail.com'] },
  { key: 'okta', name: 'Okta', vendor: 'Okta', category: 'Security', aliases: ['okta.com', 'okta'], domains: ['okta.com'] },
  { key: 'auth0', name: 'Auth0', vendor: 'Okta', category: 'Security', aliases: ['auth0'], domains: ['auth0.com'] },
  { key: 'snyk', name: 'Snyk', vendor: 'Snyk', category: 'Security', aliases: ['snyk'], domains: ['snyk.io'] },

  // Other subscriptions (streaming, productivity, memberships, AI)
  { key: 'netflix', name: 'Netflix', vendor: 'Netflix', category: 'Other', aliases: ['netflix'], domains: ['netflix.com'] },
  { key: 'spotify', name: 'Spotify', vendor: 'Spotify', category: 'Other', aliases: ['spotify'], domains: ['spotify.com'] },
  { key: 'youtube-premium', name: 'YouTube Premium', vendor: 'Google', category: 'Other', aliases: ['youtube premium', 'youtube music premium'] },
  { key: 'amazon-prime', name: 'Amazon Prime', vendor: 'Amazon', category: 'Other', aliases: ['amazon prime', 'prime video', 'prime membership'] },
  { key: 'hotstar', name: 'Disney+ Hotstar', vendor: 'Disney', category: 'Other', aliases: ['disney+ hotstar', 'disney plus hotstar', 'hotstar'] },
  { key: 'hulu', name: 'Hulu', vendor: 'Disney', category: 'Other', aliases: ['hulu'], domains: ['hulu.com'] },
  { key: 'apple-music', name: 'Apple Music', vendor: 'Apple', category: 'Other', aliases: ['apple music'] },
  { key: 'apple-tv', name: 'Apple TV+', vendor: 'Apple', category: 'Other', aliases: ['apple tv+', 'apple tv plus'] },
  { key: 'audible', name: 'Audible', vendor: 'Amazon', category: 'Other', aliases: ['audible'], domains: ['audible.com'] },
  { key: 'notion', name: 'Notion', vendor: 'Notion Labs', category: 'Other', aliases: ['notion.so', 'notion labs', 'notion'], domains: ['notion.so', 'notion.com'] },
  { key: 'todoist', name: 'Todoist', vendor: 'Doist', category: 'Other', aliases: ['todoist'], domains: ['todoist.com'] },
  { key: 'calendly', name: 'Calendly', vendor: 'Calendly', category: 'Other', aliases: ['calendly'], domains: ['calendly.com'] },
  { key: 'grammarly', name: 'Grammarly', vendor: 'Grammarly', category: 'Other', aliases: ['grammarly'], domains: ['grammarly.com'] },
  { key: 'linkedin-premium', name: 'LinkedIn Premium', vendor: 'LinkedIn', category: 'Other', aliases: ['linkedin premium', 'linkedin learning'], domains: ['linkedin.com'] },
  { key: 'x-premium', name: 'X Premium', vendor: 'X Corp', category: 'Other', aliases: ['x premium', 'twitter blue'] },
  { key: 'duolingo', name: 'Duolingo', vendor: 'Duolingo', category: 'Other', aliases: ['duolingo'], domains: ['duolingo.com'] },
  { key: 'coursera', name: 'Coursera', vendor: 'Coursera', category: 'Other', aliases: ['coursera'], domains: ['coursera.org'] },
  { key: 'perplexity', name: 'Perplexity', vendor: 'Perplexity AI', category: 'Other', aliases: ['perplexity'], domains: ['perplexity.ai'] },
  { key: 'midjourney', name: 'Midjourney', vendor: 'Midjourney', category: 'Other', aliases: ['midjourney'], domains: ['midjourney.com'] },
  { key: 'kindle-unlimited', name: 'Kindle Unlimited', vendor: 'Amazon', category: 'Other', aliases: ['kindle unlimited'] },
]);

const PLAN_WORDS = [
  'Standard',
  'Premium',
  'Plus',
  'Pro',
  'Professional',
  'Team',
  'Business',
  'Enterprise',
  'Family',
  'Individual',
  'Starter',
  'Basic',
  'Essentials',
  'Ultimate',
  'Unlimited',
  'Growth',
  'Advanced',
  'Organization',
  'Personal',
  'Student',
  'Duo',
  'Max',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function aliasPattern(alias) {
  const body = escapeRegex(alias).replace(/\\?[\s._-]+/g, '[\\s._-]+');
  return new RegExp(`(^|[^a-z0-9])${body}(?=$|[^a-z0-9])`, 'i');
}

for (const service of SERVICES) {
  service.matchers = service.aliases.map((alias) => aliasPattern(alias));
}

function domainMatches(fromEmail, domains) {
  if (!domains || domains.length === 0) return false;
  const lower = String(fromEmail || '').toLowerCase();
  const at = lower.lastIndexOf('@');
  if (at === -1) return false;
  const host = lower.slice(at + 1);
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/**
 * Finds the best matching catalog service for an email/message.
 * Sender domain match beats alias matches; alias matches in the sender/subject
 * beat matches found only in the body.
 */
function matchService({ from = '', fromEmail = '', subject = '', text = '' }) {
  const header = `${from} ${fromEmail} ${subject}`.toLowerCase();
  const body = String(text || '').slice(0, 20000).toLowerCase();
  let best = null;
  let bestScore = 0;

  SERVICES.forEach((service, index) => {
    let score = 0;
    if (domainMatches(fromEmail, service.domains)) score = Math.max(score, 5);
    for (const matcher of service.matchers) {
      if (matcher.test(header)) score = Math.max(score, 4);
      else if (matcher.test(body)) score = Math.max(score, 1);
    }
    if (score > bestScore) {
      best = { service, index };
      bestScore = score;
    } else if (score === bestScore && score > 0 && index < best.index) {
      best = { service, index };
    }
  });

  return best ? { ...best.service, score: bestScore } : null;
}

/** Matches a catalog service from a raw bank description (no email fields). */
function matchServiceFromDescription(description) {
  const text = String(description || '');
  if (!text.trim()) return null;
  let best = null;
  let bestScore = 0;
  SERVICES.forEach((service) => {
    let score = 0;
    for (const matcher of service.matchers) {
      if (matcher.test(text)) {
        const alias = matcher.source;
        score = Math.max(score, alias.includes('[\\s._-]+') || alias.length > 12 ? 3 : 2);
      }
    }
    if (score > bestScore) {
      best = { ...service, score };
      bestScore = score;
    }
  });
  return best;
}

function detectPlan(haystack, service) {
  const text = String(haystack || '');
  const brandTokens = [service.name, ...service.aliases]
    .filter((alias) => alias.length >= 3)
    .map((alias) => escapeRegex(alias).replace(/\\?[\s._-]+/g, '[\\s._-]+'));
  if (brandTokens.length === 0) return null;
  const plans = PLAN_WORDS.join('|');
  const re = new RegExp(
    `(?:${brandTokens.join('|')})[\\s._-]*(?:\\(?\\b(${plans})\\b\\)?\\s*(?:plan|membership|tier)?)`,
    'i',
  );
  const match = re.exec(text);
  if (!match) return null;
  const plan = match[1];
  const normalized = PLAN_WORDS.find((word) => word.toLowerCase() === plan.toLowerCase()) || plan;
  if (service.name.toLowerCase().includes(normalized.toLowerCase())) return null;
  return normalized;
}

module.exports = {
  SERVICES,
  PLAN_WORDS,
  escapeRegex,
  matchService,
  matchServiceFromDescription,
  detectPlan,
};
