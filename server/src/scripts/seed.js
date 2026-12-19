const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDb, disconnectDb } = require('../config/db');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const Budget = require('../models/Budget');
const Notification = require('../models/Notification');
const renewalService = require('../services/renewal.service');
const budgetService = require('../services/budget.service');
const {
  startOfUTCDay,
  addDaysUTC,
  formatDateOnly,
  parseDateOnly,
} = require('../utils/dates');

const DEMO_EMAIL = process.env.SEED_DEMO_EMAIL || 'demo@duely.app';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'DemoPass123!';
const DEMO_NAME = process.env.SEED_DEMO_NAME || 'Demo Team';

function renewalDate(daysFromToday) {
  const today = startOfUTCDay();
  return parseDateOnly(formatDateOnly(addDaysUTC(today, daysFromToday)));
}

/**
 * Sample subscriptions relative to today: renewals in 1-7 days (inside the
 * default 7-day alert window) and 10-25 days, mixed billing cycles, plus a
 * paused and a cancelled subscription so every status and filter is populated.
 */
function buildDemoSubscriptions(userId) {
  return [
    {
      userId,
      name: 'AWS Production',
      vendor: 'Amazon Web Services',
      category: 'Cloud',
      cost: 24000,
      billingCycle: 'monthly',
      nextRenewalDate: renewalDate(18),
      seats: 1,
      autoRenew: true,
      status: 'active',
      owner: 'Aditya',
      notes: 'EC2, RDS and S3 for the production account',
    },
    {
      userId,
      name: 'GitHub Team',
      vendor: 'GitHub',
      category: 'Dev Tools',
      cost: 4400,
      billingCycle: 'monthly',
      nextRenewalDate: renewalDate(2),
      seats: 10,
      autoRenew: true,
      status: 'active',
      owner: 'Aditya',
      notes: 'Code hosting and Actions minutes',
    },
    {
      userId,
      name: 'JetBrains All Products',
      vendor: 'JetBrains',
      category: 'Dev Tools',
      cost: 18000,
      billingCycle: 'yearly',
      nextRenewalDate: renewalDate(16),
      seats: 6,
      autoRenew: true,
      status: 'active',
      owner: 'Priya',
      notes: 'Annual developer tool licenses',
    },
    {
      userId,
      name: 'Figma Organization',
      vendor: 'Figma',
      category: 'Design',
      cost: 12000,
      billingCycle: 'quarterly',
      nextRenewalDate: renewalDate(5),
      seats: 5,
      autoRenew: true,
      status: 'active',
      owner: 'Priya',
      notes: 'Design system and prototypes',
    },
    {
      userId,
      name: 'Canva Pro',
      vendor: 'Canva',
      category: 'Design',
      cost: 3600,
      billingCycle: 'yearly',
      nextRenewalDate: renewalDate(14),
      seats: 3,
      autoRenew: true,
      status: 'active',
      owner: 'Meera',
      notes: 'Social and campaign creatives',
    },
    {
      userId,
      name: 'Slack Pro',
      vendor: 'Slack',
      category: 'Communication',
      cost: 8000,
      billingCycle: 'monthly',
      nextRenewalDate: renewalDate(12),
      seats: 20,
      autoRenew: true,
      status: 'active',
      owner: 'Priya',
      notes: 'Team chat for the whole company',
    },
    {
      userId,
      name: 'HubSpot Marketing Hub',
      vendor: 'HubSpot',
      category: 'Marketing',
      cost: 21600,
      billingCycle: 'yearly',
      nextRenewalDate: renewalDate(6),
      seats: 4,
      autoRenew: true,
      status: 'active',
      owner: 'Meera',
      notes: 'Email campaigns and lead workflows',
    },
    {
      userId,
      name: 'Mixpanel Growth',
      vendor: 'Mixpanel',
      category: 'Analytics',
      cost: 9600,
      billingCycle: 'quarterly',
      nextRenewalDate: renewalDate(22),
      seats: 8,
      autoRenew: true,
      status: 'active',
      owner: 'Aditya',
      notes: 'Product analytics events',
    },
    {
      userId,
      name: '1Password Business',
      vendor: '1Password',
      category: 'Security',
      cost: 4800,
      billingCycle: 'yearly',
      nextRenewalDate: renewalDate(11),
      seats: 10,
      autoRenew: true,
      status: 'active',
      owner: 'Aditya',
      notes: 'Shared vaults and SSH keys',
    },
    {
      userId,
      name: 'Miro Starter',
      vendor: 'Miro',
      category: 'Design',
      cost: 1800,
      billingCycle: 'monthly',
      nextRenewalDate: renewalDate(25),
      seats: 4,
      autoRenew: false,
      status: 'paused',
      owner: 'Priya',
      notes: 'Paused while we trial the free workspace',
    },
    {
      userId,
      name: 'Legacy CRM',
      vendor: 'Zoho',
      category: 'Other',
      cost: 12000,
      billingCycle: 'yearly',
      nextRenewalDate: renewalDate(20),
      seats: 2,
      autoRenew: false,
      status: 'cancelled',
      owner: 'Aditya',
      notes: 'Replaced by HubSpot — do not renew',
    },
  ];
}

/**
 * Budgets chosen against active monthly spend so the dashboard shows one
 * budget in each state: Design ok (71.67%), Cloud warning (80%),
 * Dev Tools exceeded (118%).
 */
function buildDemoBudgets(userId) {
  return [
    { userId, category: 'Design', monthlyLimit: 6000 },
    { userId, category: 'Cloud', monthlyLimit: 30000 },
    { userId, category: 'Dev Tools', monthlyLimit: 5000 },
  ];
}

async function seed() {
  if (!env.mongodbUri || env.mongodbUri.includes('<user>')) {
    throw new Error('MONGODB_URI must be set to seed demo data (configure server/.env or the environment)');
  }

  await connectDb(env.mongodbUri);
  try {
    const email = String(DEMO_EMAIL).trim().toLowerCase();
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.bcryptRounds);

    let user = await User.findOne({ email }).select('+passwordHash');
    if (user) {
      user.name = DEMO_NAME;
      user.passwordHash = passwordHash;
      user.currency = 'INR';
      user.alertDays = 7;
      await user.save();
    } else {
      user = await User.create({
        name: DEMO_NAME,
        email,
        passwordHash,
        currency: 'INR',
        alertDays: 7,
      });
    }

    await Promise.all([
      Notification.deleteMany({ userId: user._id }),
      Budget.deleteMany({ userId: user._id }),
      Subscription.deleteMany({ userId: user._id }),
    ]);

    await Subscription.insertMany(buildDemoSubscriptions(user._id));
    await Budget.insertMany(buildDemoBudgets(user._id));

    const sweep = await renewalService.sweepUser(user._id);
    const budgets = await budgetService.listWithStatus(user._id);
    const subscriptionCount = await Subscription.countDocuments({ userId: user._id });
    const notificationCount = await Notification.countDocuments({ userId: user._id });

    return {
      email,
      password: DEMO_PASSWORD,
      database: mongoose.connection.name,
      subscriptions: subscriptionCount,
      notifications: notificationCount,
      sweep,
      budgets: budgets.map((budget) => ({
        category: budget.category,
        status: budget.status,
        monthlyLimit: budget.monthlyLimit,
      })),
    };
  } finally {
    await disconnectDb();
  }
}

if (require.main === module) {
  seed()
    .then((summary) => {
      console.log(`[duely] Demo data seeded in database "${summary.database}"`);
      console.log(`  Email:         ${summary.email}`);
      console.log(`  Password:      ${summary.password}`);
      console.log(`  Subscriptions: ${summary.subscriptions}`);
      console.log(`  Notifications: ${summary.notifications}`);
      console.log(
        `  Budgets:       ${summary.budgets
          .map((budget) => `${budget.category} ${budget.status}`)
          .join(', ')}`,
      );
      console.log(
        `  Renewal sweep: rolled ${summary.sweep.rolled}, cancelled ${summary.sweep.cancelled}, notified ${summary.sweep.notified}`,
      );
      process.exitCode = 0;
    })
    .catch((error) => {
      console.error(`[duely] Seed failed: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { seed, buildDemoSubscriptions, buildDemoBudgets, DEMO_EMAIL, DEMO_PASSWORD };
