const SESSION_TTL = 60 * 60 * 8;
const DEFAULT_TEMPLATE = [
  "<b>{title_line}</b>",
  "",
  "نوع: {type_label}",
  "سال انتشار: {year}",
  "زبان/صدا: {audio}",
  "ژانر: {genres}",
  "امتیاز IMDb: {imdb}",
  "مدت زمان: {duration}",
  "",
  "{description}"
].join("\n");

const TEXT = {
  welcome:
    "به پنل ربات نسیم مووی خوش آمدید.\n\nاز دکمه‌های زیر استفاده کنید یا دستور /upload را بفرستید.",
  userWelcome:
    "سلام. برای دریافت فایل‌ها، از دکمه‌های دانلود زیر پست‌های کانال استفاده کنید.",
  noAccess: "شما به این بخش دسترسی ندارید.",
  cancelled: "عملیات لغو شد.",
  chooseType: "نوع محتوایی که می‌خواهید منتشر کنید را انتخاب کنید:",
  poster: "پوستر را به‌صورت عکس ارسال کنید.",
  parentId: "شناسه سریال والد را ارسال کنید.",
  season: "شماره فصل را ارسال کنید.",
  episode: "شماره قسمت را ارسال کنید.",
  title: "نام فارسی فیلم/سریال را ارسال کنید.",
  englishTitle: "نام انگلیسی را ارسال کنید یا /skip بزنید.",
  year: "سال انتشار را ارسال کنید. مثال: 2026",
  audio: "زبان/صدا را انتخاب کنید. می‌توانید چند مورد انتخاب کنید و سپس «ادامه» را بزنید.",
  genres: "ژانرها را ارسال کنید. مثال: اکشن، درام، جنایی",
  description: "خلاصه کوتاه را ارسال کنید.",
  imdb: "امتیاز IMDb را ارسال کنید یا /skip بزنید.",
  duration: "مدت زمان را ارسال کنید یا /skip بزنید. اگر فایل را به شکل Video بفرستید، ربات تلاش می‌کند خودش تشخیص دهد.",
  files:
    "فایل‌های ویدیو یا داکیومنت را ارسال کنید.\n\nهر فایل همان لحظه داخل کانال دیتابیس آرشیو می‌شود. بعد از پایان، «پیش‌نمایش» را بزنید.",
  needFile: "برای انتشار، حداقل یک فایل باید آرشیو شده باشد.",
  needPoster: "برای انتشار، پوستر لازم است.",
  needQuality: "کیفیت این فایل تشخیص داده نشد. کیفیت را انتخاب کنید:",
  archived: "فایل با موفقیت در کانال دیتابیس آرشیو شد.",
  archiveFailed:
    "آرشیو فایل در کانال دیتابیس ناموفق بود.\n\nلطفا مطمئن شوید ربات در کانال دیتابیس ادمین است و اجازه ارسال فایل دارد.",
  previewReady: "پیش‌نمایش آماده است. اگر همه چیز درست است، انتشار را بزنید.",
  published: "پست در کانال اصلی منتشر شد.",
  publishFailed:
    "انتشار در کانال اصلی ناموفق بود.\n\nلطفا مطمئن شوید ربات در کانال اصلی ادمین است و اجازه ارسال پست دارد.",
  joinRequired: "برای دریافت فایل ابتدا باید عضو کانال اصلی شوید.",
  fileMissing: "فایل پیدا نشد یا حذف شده است.",
  dbFileMissing:
    "پیام فایل در کانال دیتابیس پیدا نشد. اگر پیام از کانال دیتابیس حذف شده باشد، لینک دانلود از کار می‌افتد.",
  broadcastAsk: "پیام همگانی را ارسال کنید. برای لغو /cancel را بزنید.",
  broadcastDone: "ارسال همگانی تمام شد.",
  templateAsk: "قالب جدید پست را ارسال کنید.",
  templateSaved: "قالب ذخیره شد.",
  roleUpdated: "نقش کاربر به‌روزرسانی شد.",
  badUsage: "فرمت دستور درست نیست.",
  done: "ادامه",
  review: "پیش‌نمایش",
  publish: "انتشار",
  join: "عضویت در کانال",
  retry: "بررسی دوباره"
};

export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return json({ ok: true, name: "nasim-movie-bot" });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    try {
      const update = await request.json();
      await handleUpdate(update, env);
      return json({ ok: true });
    } catch (error) {
      console.error(error);
      return json({ ok: false, error: String(error?.message || error) }, { status: 200 });
    }
  }
};

async function handleUpdate(update, env) {
  if (update.callback_query) return handleCallback(update.callback_query, env);

  const message = update.message || update.edited_message;
  if (!message?.from) return;

  await recordUser(message.from, env);

  const text = (message.text || "").trim();
  if (text.startsWith("/")) return handleCommand(message, text, env);

  const session = await getSession(message.from.id, env);
  if (!session) return;

  if (session.flow === "publish") return continuePublish(message, session, env);
  if (session.flow === "broadcast") return sendBroadcast(message, env);
  if (session.flow === "template") return saveTemplate(message, env);
}

async function handleCommand(message, text, env) {
  const [commandRaw, ...args] = text.split(/\s+/);
  const command = commandRaw.split("@")[0];
  const role = await roleFor(message.from.id, env);

  if (command === "/start") {
    const payload = args.join(" ");
    if (payload.startsWith("file_")) {
      return serveFile(message, payload.slice(5), env);
    }
    return sendStart(message, role, env);
  }

  if (command === "/cancel") {
    await clearSession(message.from.id, env);
    return sendMessage(env, message.chat.id, TEXT.cancelled, mainMenu(role));
  }

  if (command === "/skip") {
    const session = await getSession(message.from.id, env);
    if (session?.flow === "publish") {
      return continuePublish({ ...message, text: "" }, session, env, true);
    }
  }

  if (command === "/upload" || command === "/movie" || command === "/series" || command === "/episode") {
    if (!canPublish(role)) return deny(message, env);
    if (command === "/movie") return startPublish(message, "movie", env);
    if (command === "/series") return startPublish(message, "series", env);
    if (command === "/episode") return startPublish(message, "episode", env);
    return sendMessage(env, message.chat.id, TEXT.chooseType, typeKeyboard());
  }

  if (command === "/broadcast") {
    if (!canManage(role)) return deny(message, env);
    await putSession(message.from.id, { flow: "broadcast" }, env);
    return sendMessage(env, message.chat.id, TEXT.broadcastAsk);
  }

  if (command === "/template") {
    if (!canManage(role)) return deny(message, env);
    const inlineTemplate = text.replace(/^\/template(@\w+)?\s*/i, "").trim();
    if (inlineTemplate) {
      await saveTemplate({ ...message, text: inlineTemplate }, env);
      return;
    }
    await putSession(message.from.id, { flow: "template" }, env);
    return sendMessage(env, message.chat.id, TEXT.templateAsk);
  }

  if (command === "/addadmin" || command === "/removeadmin") {
    if (role !== "owner") return deny(message, env);
    return changeRole(message, args[0], command === "/addadmin" ? "admin" : "removeAdmin", env);
  }

  if (command === "/addpublisher" || command === "/removepublisher") {
    if (!canManage(role)) return deny(message, env);
    return changeRole(message, args[0], command === "/addpublisher" ? "publisher" : "removePublisher", env);
  }

  if (command === "/help") {
    return sendMessage(env, message.chat.id, help(role), mainMenu(role));
  }
}

async function handleCallback(query, env) {
  const data = query.data || "";
  const role = await roleFor(query.from.id, env);
  await recordUser(query.from, env);

  if (data.startsWith("new:")) {
    if (!canPublish(role)) return answerCallback(env, query.id, TEXT.noAccess, true);
    await answerCallback(env, query.id);
    return startPublish({ ...query.message, from: query.from }, data.slice(4), env);
  }

  if (data === "menu") {
    await answerCallback(env, query.id);
    return sendStart({ ...query.message, from: query.from }, role, env);
  }

  const session = await getSession(query.from.id, env);
  if (!session?.flow) {
    return answerCallback(env, query.id);
  }

  if (data.startsWith("audio:")) {
    session.data.audio = toggle(session.data.audio || [], data.slice(6));
    await putSession(query.from.id, session, env);
    return answerCallback(env, query.id, `انتخاب شده: ${(session.data.audio || []).join("، ") || "هیچکدام"}`);
  }

  if (data === "audio_done") {
    session.step = "genres";
    await putSession(query.from.id, session, env);
    await answerCallback(env, query.id);
    return sendMessage(env, query.message.chat.id, TEXT.genres);
  }

  if (data.startsWith("quality:")) {
    const pending = session.pendingFile;
    if (!pending) return answerCallback(env, query.id);

    pending.quality = data.slice(8);
    await answerCallback(env, query.id, pending.quality);
    return archivePendingFile(query.message.chat.id, query.from.id, session, pending, env);
  }

  if (data === "review") {
    await answerCallback(env, query.id);
    return showPreview(query.message.chat.id, query.from.id, session, env);
  }

  if (data === "publish") {
    await answerCallback(env, query.id);
    return publishContent(query.message.chat.id, query.from.id, session, env);
  }

  return answerCallback(env, query.id);
}

async function sendStart(message, role, env) {
  const text = canPublish(role) ? TEXT.welcome : TEXT.userWelcome;
  return sendMessage(env, message.chat.id, text, mainMenu(role));
}

async function startPublish(message, type, env) {
  const session = {
    flow: "publish",
    step: type === "episode" ? "parentId" : "poster",
    data: {
      type,
      files: [],
      audio: []
    }
  };
  await putSession(message.from.id, session, env);
  return sendMessage(env, message.chat.id, promptForStep(session.step));
}

async function continuePublish(message, session, env, skipped = false) {
  if (session.pendingFile) {
    return sendMessage(env, message.chat.id, TEXT.needQuality, qualityKeyboard());
  }

  const data = session.data;
  const userId = message.from.id;

  switch (session.step) {
    case "parentId":
      data.parentId = cleanText(message.text);
      session.step = "season";
      break;
    case "season":
      data.season = cleanText(message.text);
      session.step = "episode";
      break;
    case "episode":
      data.episode = cleanText(message.text);
      session.step = "poster";
      break;
    case "poster": {
      const photo = largestPhoto(message.photo);
      if (!photo) return sendMessage(env, message.chat.id, TEXT.poster);
      data.posterFileId = photo.file_id;
      session.step = "title";
      break;
    }
    case "title":
      data.title = cleanText(message.text);
      session.step = "englishTitle";
      break;
    case "englishTitle":
      data.englishTitle = skipped ? "" : cleanText(message.text);
      session.step = "year";
      break;
    case "year":
      data.year = cleanText(message.text);
      session.step = "audio";
      await putSession(userId, session, env);
      return sendMessage(env, message.chat.id, TEXT.audio, audioKeyboard(data.audio));
    case "genres":
      data.genres = cleanText(message.text);
      session.step = "description";
      break;
    case "description":
      data.description = cleanText(message.text);
      session.step = "imdb";
      break;
    case "imdb":
      data.imdb = skipped ? "" : cleanText(message.text);
      session.step = "duration";
      break;
    case "duration":
      data.duration = skipped ? "" : cleanText(message.text);
      session.step = "files";
      break;
    case "files":
      return receiveFile(message, session, env);
    default:
      await clearSession(userId, env);
      return sendMessage(env, message.chat.id, TEXT.cancelled);
  }

  await putSession(userId, session, env);
  return sendMessage(env, message.chat.id, promptForStep(session.step));
}

async function receiveFile(message, session, env) {
  const media = extractMedia(message);
  if (!media) {
    return sendMessage(env, message.chat.id, TEXT.files, fileActionsKeyboard());
  }

  const pending = {
    ...media,
    audio: session.data.audio || [],
    uploadedBy: message.from.id,
    originalMessageId: message.message_id,
    originalChatId: message.chat.id
  };

  if (!session.data.duration && pending.duration) {
    session.data.duration = formatDuration(pending.duration);
  }

  if (!pending.quality) {
    session.pendingFile = pending;
    await putSession(message.from.id, session, env);
    return sendMessage(env, message.chat.id, TEXT.needQuality, qualityKeyboard());
  }

  return archivePendingFile(message.chat.id, message.from.id, session, pending, env);
}

async function archivePendingFile(chatId, userId, session, file, env) {
  let archived;
  try {
    archived = await sendMediaToDbChannel(file, env);
  } catch (error) {
    await putSession(userId, session, env);
    return sendMessage(env, chatId, `${TEXT.archiveFailed}\n\nخطا: ${escapeHtml(error.message || error)}`);
  }

  const id = crypto.randomUUID();
  const stored = {
    id,
    kind: file.kind,
    fileId: file.fileId,
    fileUniqueId: file.fileUniqueId,
    fileName: file.fileName || "",
    mimeType: file.mimeType || "",
    fileSize: file.fileSize || 0,
    sizeLabel: formatBytes(file.fileSize),
    quality: file.quality,
    duration: file.duration ? formatDuration(file.duration) : "",
    audio: file.audio || [],
    dbChatId: env.DB_CHANNEL_ID,
    dbMessageId: archived.result?.message_id,
    createdAt: new Date().toISOString()
  };

  session.data.files.push(stored);
  delete session.pendingFile;
  await env.BOT_KV.put(`file:${id}`, JSON.stringify(stored));
  await putSession(userId, session, env);

  return sendMessage(
    env,
    chatId,
    [
      TEXT.archived,
      "",
      `کیفیت: ${escapeHtml(stored.quality)}`,
      `حجم: ${escapeHtml(stored.sizeLabel || "-")}`,
      stored.duration ? `زمان: ${escapeHtml(stored.duration)}` : "",
      `پیام دیتابیس: ${escapeHtml(String(stored.dbMessageId || "-"))}`
    ].filter(Boolean).join("\n"),
    fileActionsKeyboard()
  );
}

async function showPreview(chatId, userId, session, env) {
  const validation = validateContent(session.data);
  if (validation) return sendMessage(env, chatId, validation, fileActionsKeyboard());

  const caption = await renderCaption(session.data, env);
  await sendPhoto(env, chatId, session.data.posterFileId, caption, downloadKeyboard(session.data.files, env));
  return sendMessage(env, chatId, TEXT.previewReady, publishKeyboard());
}

async function publishContent(chatId, userId, session, env) {
  const validation = validateContent(session.data);
  if (validation) return sendMessage(env, chatId, validation, fileActionsKeyboard());

  const contentId = crypto.randomUUID();
  const entry = {
    id: contentId,
    ...session.data,
    createdBy: userId,
    createdAt: new Date().toISOString()
  };

  const caption = await renderCaption(entry, env);
  let published;
  try {
    published = await sendPhoto(env, env.MAIN_CHANNEL_ID, entry.posterFileId, caption, downloadKeyboard(entry.files, env));
  } catch (error) {
    return sendMessage(env, chatId, `${TEXT.publishFailed}\n\nخطا: ${escapeHtml(error.message || error)}`);
  }

  entry.mainChatId = env.MAIN_CHANNEL_ID;
  entry.mainMessageId = published.result?.message_id;

  await env.BOT_KV.put(`content:${contentId}`, JSON.stringify(entry));
  if (entry.type === "series") await env.BOT_KV.put(`series:${contentId}`, JSON.stringify(entry));
  if (entry.type === "episode" && entry.parentId) {
    await addEpisodeToSeries(entry.parentId, contentId, env);
  }

  await clearSession(userId, env);
  return sendMessage(env, chatId, `${TEXT.published}\n\nشناسه محتوا: ${contentId}`, mainMenu(await roleFor(userId, env)));
}

async function serveFile(message, fileId, env) {
  const file = await getJson(env, `file:${fileId}`);
  if (!file) return sendMessage(env, message.chat.id, TEXT.fileMissing);

  const joined = await isMainChannelMember(message.from.id, env);
  if (!joined) {
    return sendMessage(env, message.chat.id, TEXT.joinRequired, {
      inline_keyboard: [[
        { text: TEXT.join, url: channelUrl(env) },
        { text: TEXT.retry, url: `https://t.me/${env.BOT_USERNAME}?start=file_${fileId}` }
      ]]
    });
  }

  if (file.dbMessageId) {
    try {
      return telegram(env, "copyMessage", {
        chat_id: message.chat.id,
        from_chat_id: file.dbChatId,
        message_id: file.dbMessageId
      });
    } catch {
      return sendByFileId(message.chat.id, file, env);
    }
  }

  return sendByFileId(message.chat.id, file, env);
}

async function sendBroadcast(message, env) {
  const role = await roleFor(message.from.id, env);
  if (!canManage(role)) return deny(message, env);

  const users = await getJson(env, "users:index", []);
  let sent = 0;

  for (const userId of users) {
    try {
      if (message.text) {
        await sendMessage(env, userId, message.text);
      } else {
        await telegram(env, "copyMessage", {
          chat_id: userId,
          from_chat_id: message.chat.id,
          message_id: message.message_id
        });
      }
      sent++;
    } catch {
      // Users can block the bot; continue with the rest.
    }
  }

  await clearSession(message.from.id, env);
  return sendMessage(env, message.chat.id, `${TEXT.broadcastDone}\nارسال موفق: ${sent} از ${users.length}`);
}

async function saveTemplate(message, env) {
  const role = await roleFor(message.from.id, env);
  if (!canManage(role)) return deny(message, env);

  const template = cleanText(message.text);
  if (!template) return sendMessage(env, message.chat.id, TEXT.badUsage);

  const settings = await getSettings(env);
  settings.template = template;
  await putSettings(settings, env);
  await clearSession(message.from.id, env);
  return sendMessage(env, message.chat.id, TEXT.templateSaved, mainMenu(role));
}

async function changeRole(message, rawId, action, env) {
  const targetId = Number(rawId);
  if (!Number.isFinite(targetId)) return sendMessage(env, message.chat.id, `${TEXT.badUsage}\nمثال: /addpublisher 123456`);

  const settings = await getSettings(env);
  settings.admins ||= [];
  settings.publishers ||= [];

  if (action === "admin") settings.admins = unique([...settings.admins, targetId]);
  if (action === "publisher") settings.publishers = unique([...settings.publishers, targetId]);
  if (action === "removeAdmin") settings.admins = settings.admins.filter((id) => Number(id) !== targetId);
  if (action === "removePublisher") settings.publishers = settings.publishers.filter((id) => Number(id) !== targetId);

  await putSettings(settings, env);
  return sendMessage(env, message.chat.id, TEXT.roleUpdated);
}

function validateContent(data) {
  if (!data.posterFileId) return TEXT.needPoster;
  if (!data.files?.length) return TEXT.needFile;
  if (!data.title) return TEXT.title;
  return "";
}

async function sendMediaToDbChannel(file, env) {
  if (file.kind === "video") {
    return telegram(env, "sendVideo", {
      chat_id: env.DB_CHANNEL_ID,
      video: file.fileId,
      supports_streaming: true
    });
  }

  return telegram(env, "sendDocument", {
    chat_id: env.DB_CHANNEL_ID,
    document: file.fileId
  });
}

async function sendByFileId(chatId, file, env) {
  if (file.kind === "video") {
    return telegram(env, "sendVideo", {
      chat_id: chatId,
      video: file.fileId,
      supports_streaming: true
    });
  }

  return telegram(env, "sendDocument", {
    chat_id: chatId,
    document: file.fileId
  });
}

function extractMedia(message) {
  if (message.video) {
    return {
      kind: "video",
      fileId: message.video.file_id,
      fileUniqueId: message.video.file_unique_id,
      fileName: message.video.file_name || "",
      mimeType: message.video.mime_type || "video/mp4",
      fileSize: message.video.file_size || 0,
      duration: message.video.duration || 0,
      quality: message.video.height ? `${message.video.height}p` : null
    };
  }

  if (message.document) {
    return {
      kind: "document",
      fileId: message.document.file_id,
      fileUniqueId: message.document.file_unique_id,
      fileName: message.document.file_name || "",
      mimeType: message.document.mime_type || "",
      fileSize: message.document.file_size || 0,
      duration: detectDuration(message.document.file_name || ""),
      quality: detectQuality(message.document.file_name || "")
    };
  }

  return null;
}

function detectQuality(fileName) {
  const match = fileName.match(/\b(2160p|4k|1080p|720p|480p|360p)\b/i);
  if (!match) return null;
  const value = match[1].toLowerCase();
  if (value === "4k" || value === "2160p") return "4K";
  return value;
}

function detectDuration(fileName) {
  const hourMinute = fileName.match(/\b(\d{1,2})h(?:our)?[._ -]?(\d{1,2})m\b/i);
  if (hourMinute) return Number(hourMinute[1]) * 3600 + Number(hourMinute[2]) * 60;

  const minute = fileName.match(/\b(\d{2,3})[._ -]?(min|minute|minutes)\b/i);
  if (minute) return Number(minute[1]) * 60;

  return 0;
}

async function renderCaption(entry, env) {
  const settings = await getSettings(env);
  const titleLine = entry.englishTitle ? `${entry.title} (${entry.englishTitle})` : entry.title;
  const replacements = {
    title: escapeHtml(entry.title || ""),
    english_title: escapeHtml(entry.englishTitle || ""),
    title_line: escapeHtml(titleLine || ""),
    type: escapeHtml(entry.type || ""),
    type_label: escapeHtml(typeLabel(entry)),
    year: escapeHtml(entry.year || "-"),
    audio: escapeHtml((entry.audio || []).join("، ") || "-"),
    genres: escapeHtml(entry.genres || "-"),
    description: escapeHtml(entry.description || "-"),
    imdb: escapeHtml(entry.imdb || "-"),
    duration: escapeHtml(entry.duration || firstDuration(entry.files) || "-"),
    season: escapeHtml(entry.season || ""),
    episode: escapeHtml(entry.episode || "")
  };

  return (settings.template || DEFAULT_TEMPLATE).replace(/\{(\w+)\}/g, (_, key) => replacements[key] ?? "");
}

function typeLabel(entry) {
  if (entry.type === "series") return "سریال";
  if (entry.type === "episode") return `قسمت ${entry.episode || "؟"} فصل ${entry.season || "؟"}`;
  return "فیلم";
}

function firstDuration(files = []) {
  return files.find((file) => file.duration)?.duration || "";
}

function promptForStep(step) {
  return {
    parentId: TEXT.parentId,
    season: TEXT.season,
    episode: TEXT.episode,
    poster: TEXT.poster,
    title: TEXT.title,
    englishTitle: TEXT.englishTitle,
    year: TEXT.year,
    audio: TEXT.audio,
    genres: TEXT.genres,
    description: TEXT.description,
    imdb: TEXT.imdb,
    duration: TEXT.duration,
    files: TEXT.files
  }[step] || TEXT.welcome;
}

function mainMenu(role) {
  if (!canPublish(role)) return undefined;
  const rows = [
    [
      { text: "فیلم جدید", callback_data: "new:movie" },
      { text: "سریال جدید", callback_data: "new:series" }
    ],
    [
      { text: "قسمت جدید", callback_data: "new:episode" }
    ]
  ];

  if (canManage(role)) {
    rows.push([{ text: "راهنما", callback_data: "menu" }]);
  }

  return { inline_keyboard: rows };
}

function typeKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "فیلم", callback_data: "new:movie" },
        { text: "سریال", callback_data: "new:series" }
      ],
      [{ text: "قسمت سریال", callback_data: "new:episode" }]
    ]
  };
}

function audioKeyboard(selected = []) {
  const mark = (label) => selected.includes(label) ? `✓ ${label}` : label;
  return {
    inline_keyboard: [
      [
        { text: mark("دوبله فارسی"), callback_data: "audio:دوبله فارسی" },
        { text: mark("زیرنویس فارسی"), callback_data: "audio:زیرنویس فارسی" }
      ],
      [
        { text: mark("زبان اصلی"), callback_data: "audio:زبان اصلی" },
        { text: TEXT.done, callback_data: "audio_done" }
      ]
    ]
  };
}

function qualityKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "480p", callback_data: "quality:480p" },
        { text: "720p", callback_data: "quality:720p" }
      ],
      [
        { text: "1080p", callback_data: "quality:1080p" },
        { text: "4K", callback_data: "quality:4K" }
      ]
    ]
  };
}

function fileActionsKeyboard() {
  return {
    inline_keyboard: [[{ text: TEXT.review, callback_data: "review" }]]
  };
}

function publishKeyboard() {
  return {
    inline_keyboard: [
      [{ text: TEXT.publish, callback_data: "publish" }],
      [{ text: "بازگشت به آپلود فایل", callback_data: "review" }]
    ]
  };
}

function downloadKeyboard(files = [], env) {
  const rows = files.map((file) => {
    const parts = [file.quality, file.audio?.join("، "), file.sizeLabel].filter(Boolean);
    return [{
      text: `دریافت ${parts.join(" - ")}`,
      url: `https://t.me/${env.BOT_USERNAME}?start=file_${file.id}`
    }];
  });

  return rows.length ? { inline_keyboard: rows } : undefined;
}

async function addEpisodeToSeries(parentId, episodeId, env) {
  const key = `series:${parentId}:episodes`;
  const episodes = await getJson(env, key, []);
  episodes.push(episodeId);
  await env.BOT_KV.put(key, JSON.stringify(unique(episodes)));
}

async function isMainChannelMember(userId, env) {
  try {
    const result = await telegram(env, "getChatMember", {
      chat_id: env.MAIN_CHANNEL_ID,
      user_id: userId
    });
    return ["creator", "administrator", "member"].includes(result.result?.status);
  } catch {
    return false;
  }
}

async function roleFor(userId, env) {
  const settings = await getSettings(env);
  if (String(userId) === String(env.OWNER_ID)) return "owner";
  if ((settings.admins || []).map(String).includes(String(userId))) return "admin";
  if ((settings.publishers || []).map(String).includes(String(userId))) return "publisher";
  return "user";
}

function canManage(role) {
  return role === "owner" || role === "admin";
}

function canPublish(role) {
  return role === "owner" || role === "admin" || role === "publisher";
}

async function deny(message, env) {
  return sendMessage(env, message.chat.id, TEXT.noAccess);
}

async function getSettings(env) {
  const existing = await getJson(env, "settings");
  return {
    admins: [],
    publishers: [],
    template: DEFAULT_TEMPLATE,
    ...existing
  };
}

function putSettings(settings, env) {
  return env.BOT_KV.put("settings", JSON.stringify(settings));
}

async function recordUser(from, env) {
  const current = await getJson(env, `user:${from.id}`, {});
  await env.BOT_KV.put(`user:${from.id}`, JSON.stringify({
    ...current,
    id: from.id,
    firstName: from.first_name || "",
    lastName: from.last_name || "",
    username: from.username || "",
    updatedAt: new Date().toISOString()
  }));

  const users = await getJson(env, "users:index", []);
  if (!users.map(String).includes(String(from.id))) {
    users.push(from.id);
    await env.BOT_KV.put("users:index", JSON.stringify(users));
  }
}

async function putSession(userId, session, env) {
  return env.BOT_KV.put(`session:${userId}`, JSON.stringify(session), { expirationTtl: SESSION_TTL });
}

async function getSession(userId, env) {
  return getJson(env, `session:${userId}`);
}

async function clearSession(userId, env) {
  return env.BOT_KV.delete(`session:${userId}`);
}

async function getJson(env, key, fallback = null) {
  const raw = await env.BOT_KV.get(key);
  return raw ? JSON.parse(raw) : fallback;
}

async function sendMessage(env, chatId, text, replyMarkup) {
  return telegram(env, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: replyMarkup
  });
}

async function sendPhoto(env, chatId, photo, caption, replyMarkup) {
  return telegram(env, "sendPhoto", {
    chat_id: chatId,
    photo,
    caption,
    parse_mode: "HTML",
    reply_markup: replyMarkup
  });
}

async function answerCallback(env, callbackQueryId, text, showAlert = false) {
  return telegram(env, "answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert
  });
}

async function telegram(env, method, body) {
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(stripUndefined(body))
  });
  const payload = await response.json();
  if (!payload.ok) {
    throw new Error(payload.description || `Telegram ${method} failed`);
  }
  return payload;
}

function largestPhoto(photos = []) {
  return photos.reduce((best, photo) => {
    if (!best) return photo;
    return (photo.file_size || 0) > (best.file_size || 0) ? photo : best;
  }, null);
}

function formatBytes(bytes = 0) {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDuration(seconds = 0) {
  if (!seconds) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h} ساعت و ${m} دقیقه`;
  return `${m} دقیقه`;
}

function channelUrl(env) {
  if (env.MAIN_CHANNEL_URL) return env.MAIN_CHANNEL_URL;
  const id = String(env.MAIN_CHANNEL_ID || "");
  if (id.startsWith("@")) return `https://t.me/${id.slice(1)}`;
  return "https://t.me/";
}

function cleanText(value = "") {
  return String(value).trim();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function stripUndefined(value) {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null));
}

function toggle(values, value) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function unique(values) {
  return [...new Set(values)];
}

function json(value, init = {}) {
  return new Response(JSON.stringify(value), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...(init.headers || {})
    }
  });
}

function help(role) {
  const common = [
    "/start - شروع",
    "/cancel - لغو عملیات فعلی"
  ];

  if (canPublish(role)) {
    common.push(
      "/upload - شروع انتشار",
      "/movie - فیلم جدید",
      "/series - سریال جدید",
      "/episode - قسمت جدید"
    );
  }

  if (canManage(role)) {
    common.push(
      "/broadcast - ارسال پیام همگانی",
      "/template - تغییر قالب پست",
      "/addpublisher USER_ID - افزودن ناشر",
      "/removepublisher USER_ID - حذف ناشر"
    );
  }

  if (role === "owner") {
    common.push(
      "/addadmin USER_ID - افزودن ادمین",
      "/removeadmin USER_ID - حذف ادمین"
    );
  }

  return common.join("\n");
}
