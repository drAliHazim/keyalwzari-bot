const TelegramBot = require("node-telegram-bot-api");
const fs = require("fs");
const OpenAI = require("openai");

const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const channel = "@KeyAlwzari";
const ADMIN_ID = 2145904033;

const STUDY_CHANNEL_ID = -1003770958478;

const SUBJECTS = [
  "📐 رياضيات",
  "📖 عربي",
  "🇬🇧 انكليزي",
  "🧬 احياء",
  "🧪 كيمياء",
  "⚡ فيزياء",
  "📿 اسلامية"
];

const SUBJECT_LINKS = {
  "📐 رياضيات": "https://t.me/+qDOlp4n25qUwZDAy",
  "📖 عربي": "https://t.me/+DAu2BWzoej1kNjVi",
  "🇬🇧 انكليزي": "https://t.me/+Lbpq5mFU8V02NzAy",
  "🧬 احياء": "https://t.me/+Wj9let92g9AxMTUy",
  "🧪 كيمياء": "https://t.me/+PmtdDmKgEx00NWMy",
  "⚡ فيزياء": "https://t.me/+zv07XRctGRs5ZDQy",
  "📿 اسلامية": "https://t.me/+sJxRmzf6uvMxOWEy"
};

const ANNOUNCEMENTS_LINK = "https://t.me/+dITRKjQmU19hY2Yy";

let supportMode = {};
let ratingMode = {};
let currentSubject = {};
let progressMode = {};

function loadJSON(file) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify({}, null, 4));
      return {};
    }

    const raw = fs.readFileSync(file, "utf8").trim();
    if (!raw) {
      fs.writeFileSync(file, JSON.stringify({}, null, 4));
      return {};
    }

    return JSON.parse(raw);
  } catch {
    fs.writeFileSync(file, JSON.stringify({}, null, 4));
    return {};
  }
}

function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 4));
}

function ensureUser(users, id) {
  if (!users[id] || typeof users[id] !== "object") {
    users[id] = {
      points: 0,
      lastCheckIn: null,
      ratings: {}
    };
  }

  if (typeof users[id].points !== "number") {
    users[id].points = 0;
  }

  if (!("lastCheckIn" in users[id])) {
    users[id].lastCheckIn = null;
  }

  if (!users[id].ratings || typeof users[id].ratings !== "object") {
    users[id].ratings = {};
  }

  return users;
}

async function isSubscribed(userId) {
  try {
    const res = await bot.getChatMember(channel, userId);
    return ["member", "administrator", "creator"].includes(res.status);
  } catch {
    return false;
  }
}

function mainMenu(chatId) {
  bot.sendMessage(chatId, "اختر:", {
    reply_markup: {
      keyboard: [
        ["📚 المواد", "📊 الترتيب"],
        ["✅ تسجيل حضور", "🆘 دعم"],
        ["🔥 ادرس معنا", "🧠 تقييمي"],
        ["📌 سجل إنجازك"],
        ["📅 جدولي الذكي"]
      ],
      resize_keyboard: true
    }
  });
}

function subjectsMenu(chatId) {
  bot.sendMessage(chatId, "اختر المادة:", {
    reply_markup: {
      keyboard: [
        ["📐 رياضيات", "📖 عربي"],
        ["🇬🇧 انكليزي", "🧬 احياء"],
        ["🧪 كيمياء", "⚡ فيزياء"],
        ["📿 اسلامية"],
        ["🔙 رجوع"]
      ],
      resize_keyboard: true
    }
  });
}

function ratingMenu(chatId, users, id) {
  const ratings = users[id]?.ratings || {};
  const remaining = SUBJECTS.filter((subject) => !(subject in ratings));

  if (remaining.length === 0) {
    bot.sendMessage(chatId, "✅ كملت تقييم كل المواد. هسه تكدر تضغط 📅 جدولي الذكي");
    mainMenu(chatId);
    return;
  }

  bot.sendMessage(
    chatId,
    `اختار المادة حتى تقييم نفسك بيها:\n\nالمتبقي: ${remaining.length} مادة`,
    {
      reply_markup: {
        keyboard: [
          ["📐 رياضيات", "📖 عربي"],
          ["🇬🇧 انكليزي", "🧬 احياء"],
          ["🧪 كيمياء", "⚡ فيزياء"],
          ["📿 اسلامية"],
          ["🔙 رجوع"]
        ],
        resize_keyboard: true
      }
    }
  );
}

function getReaction(subject, num) {
  if (num <= 3) {
    return `📉 ${subject}\nمستواك حالياً ضعيف\nراح تنعطى أولوية عالية بالجدول`;
  }

  if (num <= 6) {
    return `📊 ${subject}\nمستواك متوسط\nتحتاج مراجعة مركزة وتثبيت`;
  }

  return `📈 ${subject}\nمستواك جيد\nراح تكون بمرحلة متقدمة نسبياً`;
}

function getNextSubject(users, id) {
  return SUBJECTS.find((subject) => !(subject in users[id].ratings)) || null;
}

function handleCheckIn(id, users) {
  const today = new Date().toISOString().split("T")[0];

  ensureUser(users, id);

  if (users[id].lastCheckIn === today) {
    return { users, message: "❌ انت مسجل اليوم" };
  }

  users[id].lastCheckIn = today;
  users[id].points += 10;

  return { users, message: "✅ تم تسجيل حضورك +10 نقاط" };
}

function showLeaderboard(chatId, users) {
  const sorted = Object.entries(users)
    .filter(([_, value]) => value && typeof value === "object")
    .sort((a, b) => (b[1].points || 0) - (a[1].points || 0))
    .slice(0, 10);

  let text = "🏆 الترتيب:\n\n";

  if (sorted.length === 0) {
    text += "لا يوجد طلاب بعد";
  } else {
    sorted.forEach((u, i) => {
      text += `${i + 1}. ${u[0]} - ${u[1].points || 0} نقطة\n`;
    });
  }

  bot.sendMessage(chatId, text);
}

async function generatePlan(ratings) {
  const today = new Date().toISOString().split("T")[0];

  const prompt = `
أنت خبير أكاديمي عراقي مختص بجداول مراجعة السادس الاعدادي الفرع العلمي في العراق للامتحانات الوزارية.

هذه تقييمات الطالب لنفسه من 1 إلى 10:
${JSON.stringify(ratings, null, 2)}

المطلوب:
أنشئ جدول مراجعة احترافي من تاريخ ${today} إلى 20/6/2026.

قواعد الجدول:
- اعتمد على منهج السادس العلمي العراقي
- رتب المواد من الأضعف إلى الأقوى حسب تقييم الطالب

- ⚠️ مدة كل مادة:
  - لا تقل عن 7 أيام أبداً
  - لا تزيد عن 12 يوم كحد أقصى
  - لا تسمح بأي مادة تأخذ يوم أو يومين فقط

- المواد الضعيفة:
  - تأخذ مدة أطول (10 إلى 12 يوم)

- المواد المتوسطة:
  - تأخذ مدة متوسطة (8 إلى 10 أيام)

- المواد القوية:
  - تأخذ مدة أقل لكن لا تقل عن 7 أيام

- الهدف:
  توزيع الوقت بشكل متوازن بحيث يراجع الطالب كل المواد بعمق بدون ضغط أو استعجال

- اجعل الجدول قريب جداً من أسلوب جداول الأساتذة العراقيين والخبراء
- اجعل كل مادة على شكل مرحلة منفصلة بمدة متصلة
- الهدف من كل مرحلة يكون قصيراً وواضحاً

- لا تستخدم هاشتاكات ولا Markdown غريب
- لا تكتب مقدمة طويلة
- استخدم نفس أسماء المواد كما هي في التقييمات
- اجعل المخرجات واضحة جداً ومناسبة لرسالة تيليجرام
- يجب أن ينتهي الجدول بالضبط بتاريخ 20/6/2026

صيغة الجواب المطلوبة فقط:
📅 جدولك الذكي للمراجعة

📌 المرحلة 1
[اسم المادة]
من [تاريخ البداية] إلى [تاريخ النهاية]
- [هدف مختصر]

📌 المرحلة 2
[اسم المادة]
من [تاريخ البداية] إلى [تاريخ النهاية]
- [هدف مختصر]

كرر ذلك لكل المواد

━━━━━━━━━━━━━━

📌 ملاحظة مهمة:
جميع المراجعات راح تنزل بنفس الوقت بالقنوات
وانت تكدر تمشي على هذا الجدول وترجع للقنوات وتبلش من البداية حسب خطتك

🔥 التزم بالجدول يومياً
`;

  const res = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }]
  });

  return res.choices[0].message.content;
}

bot.onText(/\/reply (.+)/, async (msg, match) => {
  if (msg.chat.id != ADMIN_ID) return;

  const args = match[1].split(" ");
  const userId = args[0];
  const message = args.slice(1).join(" ").trim();

  if (!userId || !message) {
    bot.sendMessage(msg.chat.id, "صيغة الرد:\n/reply userId الرسالة");
    return;
  }

  try {
    await bot.sendMessage(userId, "📩 رد الدعم:\n" + message);
    bot.sendMessage(msg.chat.id, "✅ تم ارسال الرد");
  } catch {
    bot.sendMessage(msg.chat.id, "❌ ما كدرت ارسل الرد");
  }
});

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const id = String(msg.from.id);
  let text = msg.text;

  if (!text) return;
  text = text.trim();

  let users = loadJSON("./users.json");
  let codes = loadJSON("./codes.json");

  if (supportMode[id]) {
    try {
      await bot.sendMessage(
        ADMIN_ID,
        `📩 من: ${id}\n${text}\n\nللرد:\n/reply ${id} جوابك`
      );
      await bot.sendMessage(chatId, "✅ تم ارسال رسالتك");
    } catch {
      await bot.sendMessage(chatId, "❌ صار خطأ بارسال الرسالة");
    }

    supportMode[id] = false;
    return;
  }

  if (progressMode[id]) {
  const progressText = text;
  const name = msg.from.first_name || "طالب";
  const mention = `<a href="tg://user?id=${id}">${name}</a>`;

  await bot.sendMessage(chatId, "✅ تم تسجيل إنجازك 🔥");

  await bot.sendMessage(
    ADMIN_ID,
    `🔥 إنجاز جديد (للمراجعة)

👤 ${mention}
📚 ${progressText}

— ارسل انجازك داخل البوت`,
    { parse_mode: "HTML" }
  );

  progressMode[id] = false;
  return;
}
  if (!(await isSubscribed(id))) {
    bot.sendMessage(chatId, `📢 اشترك بالقناة أولاً:\n${channel}`);
    return;
  }

  if (text === "/start") {
    if (users[id]) {
      users = ensureUser(users, id);
      saveJSON("./users.json", users);
      mainMenu(chatId);
    } else {
      bot.sendMessage(chatId, "🔑 ارسل كود التفعيل");
    }
    return;
  }

  const code = text.toUpperCase();

  if (codes[code]) {
    if (codes[code].used === true) {
      if (String(codes[code].telegram_id) === id) {
        bot.sendMessage(chatId, "✅ الكود متفعل مسبقاً");
        users = ensureUser(users, id);
        saveJSON("./users.json", users);
        mainMenu(chatId);
      } else {
        bot.sendMessage(chatId, "❌ الكود مستخدم");
      }
      return;
    }

    codes[code].used = true;
    codes[code].telegram_id = id;
    saveJSON("./codes.json", codes);

    users[id] = {
      points: 0,
      lastCheckIn: null,
      ratings: {}
    };
    saveJSON("./users.json", users);

    bot.sendMessage(chatId, "✅ تم التفعيل بنجاح 🎉");
    mainMenu(chatId);
    return;
  }

  if (!users[id]) {
    bot.sendMessage(chatId, "🔒 ارسل كود التفعيل");
    return;
  }

  users = ensureUser(users, id);
  saveJSON("./users.json", users);

  if (text === "📚 المواد") {
    subjectsMenu(chatId);
    return;
  }

  if (text === "📊 الترتيب") {
    showLeaderboard(chatId, users);
    return;
  }

  if (text === "✅ تسجيل حضور") {
    const result = handleCheckIn(id, users);
    saveJSON("./users.json", result.users);
    bot.sendMessage(chatId, result.message);
    return;
  }

  if (text === "🆘 دعم") {
    supportMode[id] = true;
    bot.sendMessage(chatId, "✍️ اكتب رسالتك");
    return;
  }

  if (text === "🔥 ادرس معنا") {
    bot.sendMessage(
      chatId,
      `🔥 ادرس معنا

هاي القناة مخصصة للتحديات اليومية والدراسة الجماعية ورفع الهمّة.

📢 رابط القناة:
${ANNOUNCEMENTS_LINK}`
    );
    return;
  }

  if (text === "📌 سجل إنجازك") {
    progressMode[id] = true;
    bot.sendMessage(chatId, "📌 اكتب شنو أنجزت اليوم");
    return;
  }

  if (text === "🧠 تقييمي") {
    ratingMode[id] = true;
    currentSubject[id] = null;
    ratingMenu(chatId, users, id);
    return;
  }

  if (ratingMode[id] && SUBJECTS.includes(text)) {
    currentSubject[id] = text;

    if (users[id].ratings[text] !== undefined) {
      bot.sendMessage(
        chatId,
        `📌 ${text}\nمقيّمها مسبقاً بدرجة ${users[id].ratings[text]}\n\nاكتب رقم جديد من 1 إلى 10 إذا تريد تغيّرها`
      );
      return;
    }

    bot.sendMessage(chatId, `✍️ قيّم نفسك بمادة ${text} من 1 إلى 10`);
    return;
  }

  if (ratingMode[id] && currentSubject[id]) {
    const num = parseInt(text);

    if (isNaN(num) || num < 1 || num > 10) {
      bot.sendMessage(chatId, "❌ اكتب رقم من 1 إلى 10 فقط");
      return;
    }

    users = ensureUser(users, id);
    users[id].ratings[currentSubject[id]] = num;
    saveJSON("./users.json", users);

    const subjectName = currentSubject[id];
    const reaction = getReaction(subjectName, num);
    const next = getNextSubject(users, id);

    currentSubject[id] = null;

    if (!next) {
      ratingMode[id] = false;
      bot.sendMessage(
        chatId,
        `✅ تم حفظ التقييم\n\n${reaction}\n\n🔥 كملت تقييم كل المواد\nهسه تكدر تضغط 📅 جدولي الذكي`
      );
      mainMenu(chatId);
    } else {
      bot.sendMessage(
        chatId,
        `✅ تم حفظ التقييم\n\n${reaction}\n\n📌 المادة التالية:\n${next}\n\nاختارها وكمل 👇`
      );
      ratingMenu(chatId, users, id);
    }

    return;
  }

  if (text === "📅 جدولي الذكي") {
    const ratedCount = Object.keys(users[id].ratings || {}).length;

    if (ratedCount < SUBJECTS.length) {
      bot.sendMessage(chatId, `❌ لازم تكمل تقييم كل المواد أولاً\nالمكتمل حالياً: ${ratedCount}/${SUBJECTS.length}`);
      return;
    }

    bot.sendMessage(chatId, "⏳ جاري إنشاء الجدول الذكي...");

    try {
      const plan = await generatePlan(users[id].ratings);
      await bot.sendMessage(chatId, plan);
    } catch (error) {
      if (error?.status === 429) {
        bot.sendMessage(chatId, "❌ رصيد الـ AI غير كافي حالياً أو انتهت الكوتا");
      } else {
        bot.sendMessage(chatId, "❌ صار خطأ بإنشاء الجدول الذكي");
      }
    }

    return;
  }

  if (SUBJECT_LINKS[text]) {
    bot.sendMessage(chatId, `${text}:\n${SUBJECT_LINKS[text]}`);
    return;
  }

  if (text === "🔙 رجوع") {
    ratingMode[id] = false;
    currentSubject[id] = null;
    mainMenu(chatId);
    return;
  }

  bot.sendMessage(chatId, "📌 استخدم الأزرار");
});