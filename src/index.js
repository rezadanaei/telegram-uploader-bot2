const SESSION_TTL = 60 * 60 * 6;
const DEFAULT_TEMPLATE =
  "{title_line}\n\n🎬 {type_label}\n📅 {year}\n🎙 {audio}\n🎭 {genres}\n⭐ IMDb: {imdb}\n⏱ {duration}\n\n{description}";

const I18N = {
  fa: {
    chooseLanguage: "زبان خود را انتخاب کنید:",
    savedLanguage: "زبان ذخیره شد.",
    unauthorized: "شما به این بخش دسترسی ندارید.",
    cancelled: "عملیات لغو شد.",
    startUpload: "نوع محتوا را انتخاب کنید:",
    sendPoster: "پوستر را ارسال کنید.",
    sendTitle: "نام فیلم/سریال را ارسال کنید.",
    sendEnglishTitle: "نام انگلیسی را ارسال کنید یا /skip بزنید.",
    sendYear: "سال انتشار را ارسال کنید.",
    chooseAudio: "زبان/صدا را انتخاب کنید. می‌توانید چند گزینه انتخاب کنید و سپس ادامه دهید.",
    sendGenreDesc: "ژانرها و خلاصه کوتاه را ارسال کنید.",
    sendImdb: "امتیاز IMDb را ارسال کنید یا /skip بزنید.",
    sendDuration: "مدت زمان را ارسال کنید یا /skip بزنید.",
    sendFiles: "فایل‌های ویدیو/داکیومنت را ارسال کنید. پس از پایان، دکمه بازبینی را بزنید.",
    pickQuality: "کیفیت فایل تشخیص داده نشد. کیفیت را انتخاب کنید:",
    review: "پیش‌نمایش آماده است.",
    published: "منتشر شد.",
    needJoin: "برای دریافت فایل ابتدا عضو کانال شوید.",
    fileMissing: "فایل پیدا نشد.",
    broadcastAsk: "پیام همگانی را ارسال کنید.",
    broadcastDone: "ارسال همگانی انجام شد.",
    seriesParentAsk: "شناسه سریال والد را ارسال کنید یا برای ساخت سریال جدید /new_series بزنید.",
    seasonAsk: "شماره فصل را ارسال کنید.",
    episodeAsk: "شماره قسمت را ارسال کنید.",
    join: "عضویت در کانال",
    retry: "بررسی دوباره",
    reviewButton: "بازبینی",
    publish: "انتشار",
    addMore: "افزودن فایل",
    done: "ادامه",
    skip: "رد کردن"
  },
  en: {
    chooseLanguage: "Choose your language:",
    savedLanguage: "Language saved.",
    unauthorized: "You do not have access to this section.",
    cancelled: "Operation cancelled.",
    startUpload: "Choose content type:",
    sendPoster: "Send the poster image.",
    sendTitle: "Send the movie/series title.",
    sendEnglishTitle: "Send the English title or use /skip.",
    sendYear: "Send the release year.",
    chooseAudio: "Choose language/audio. You can select multiple options, then continue.",
    sendGenreDesc: "Send genres and a short synopsis.",
    sendImdb: "Send IMDb rating or use /skip.",
    sendDuration: "Send duration or use /skip.",
    sendFiles: "Send video/document files. Tap Review when finished.",
    pickQuality: "Quality was not detected. Pick it manually:",
    review: "Preview is ready.",
    published: "Published.",
    needJoin: "Join the channel before receiving this file.",
    fileMissing: "File was not found.",
    broadcastAsk: "Send the broadcast message.",
    broadcastDone: "Broadcast finished.",
    seriesParentAsk: "Send parent series id or use /new_series to create one.",
    seasonAsk: "Send season number.",
    episodeAsk: "Send episode number.",
    join: "Join channel",
    retry: "Check again",
    reviewButton: "Review",
    publish: "Publish",
    addMore: "Add more files",
    done: "Continue",
    skip: "Skip"
  }
};

export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return json({ ok: true, service: "telegram-uploader-bot" });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const update = await request.json();
    await handleUpdate(update, env);
    return json({ ok: true });
  }
};

async function handleUpdate(update, env) {
  if (update.callback_query) {
    return handleCallback(update.callback_query, env);
  }

  const message = update.message || update.edited_message;
  if (!message?.from) return;

  await recordUser(message.from, env);

  const text = message.text?.trim();
  if (text?.startsWith("/")) {
    return handleCommand(message, text, env);
  }

  const session = await getSession(message.from.id, env);
  if (session?.flow === "broadcast") {
    return runBroadcast(message, session, env);
  }
  if (session?.flow === "publish") {
    return continuePublishWizard(message, session, env);
  }
}

async function handleCommand(message, text, env) {
  const [command, ...args] = text.split(/\s+/);
  const userId = message.from.id;
  const lang = await langForUser(userId, env);
  const role = await roleFor(userId, env);

  if (command === "/start") {
    const payload = args.join(" ");
    if (payload?.startsWith("file_")) {
      return serveDeepLinkedFile(message, payload.slice(5), env);
    }
    return startUser(message, env);
  }

  if (command === "/cancel") {
    await clearSession(userId, env);
    return sendMessage(env, message.chat.id, t(lang, "cancelled"));
  }

  if (command === "/skip") {
    const session = await getSession(userId, env);
    if (session?.flow === "publish") {
      return continuePublishWizard({ ...message, text: "" }, session, env, true);
    }
  }

  if (command === "/upload" || command === "/publish") {
    if (!canPublish(role)) return deny(message, env);
    return askContentType(message, env);
  }

  if (command === "/new_series") {
    if (!canPublish(role)) return deny(message, env);
    return startPublishSession(message, env, "series_parent");
  }

  if (command === "/add_episode") {
    if (!canPublish(role)) return deny(message, env);
    return startPublishSession(message, env, "episode");
  }

  if (command === "/broadcast") {
    if (!canManage(role)) return deny(message, env);
    await putSession(userId, { flow: "broadcast" }, env);
    return sendMessage(env, message.chat.id, t(lang, "broadcastAsk"));
  }

  if (command === "/setlang") {
    if (!canManage(role)) return deny(message, env);
    const mode = args[0];
    if (!["fa", "en", "choice"].includes(mode)) {
      return sendMessage(env, message.chat.id, "Usage: /setlang fa|en|choice");
    }
    const settings = await getSettings(env);
    settings.languageMode = mode;
    await putSettings(settings, env);
    return sendMessage(env, message.chat.id, `Language mode: ${mode}`);
  }

  if (command === "/settemplate") {
    if (!canManage(role)) return deny(message, env);
    const template = text.replace(/^\/settemplate(@\w+)?\s*/i, "").trim();
    if (!template) return sendMessage(env, message.chat.id, "Usage: /settemplate template text");
    const settings = await getSettings(env);
    settings.template = template;
    await putSettings(settings, env);
    return sendMessage(env, message.chat.id, "Template saved.");
  }

  if (command === "/addadmin" || command === "/removeadmin") {
    if (role !== "owner") return deny(message, env);
    return changeRole(message, args[0], command === "/addadmin" ? "addAdmin" : "removeAdmin", env);
  }

  if (command === "/addpublisher" || command === "/removepublisher") {
    if (!canManage(role)) return deny(message, env);
    return changeRole(message, args[0], command === "/addpublisher" ? "addPublisher" : "removePublisher", env);
  }

  if (command === "/help") {
    return sendMessage(env, message.chat.id, helpFor(role));
  }
}

async function handleCallback(query, env) {
  const userId = query.from.id;
  await recordUser(query.from, env);
  const data = query.data || "";
  const lang = await langForUser(userId, env);

  if (data.startsWith("lang:")) {
    const selected = data.slice(5);
    await updateUser(userId, { language: selected }, env);
    await answerCallback(env, query.id, t(selected, "savedLanguage"));
    return sendMessage(env, query.message.chat.id, t(selected, "savedLanguage"));
  }

  const role = await roleFor(userId, env);
  if (data.startsWith("type:")) {
    if (!canPublish(role)) return answerCallback(env, query.id, t(lang, "unauthorized"), true);
    await answerCallback(env, query.id);
    return startPublishSession(query.message, env, data.slice(5), userId);
  }

  const session = await getSession(userId, env);
  if (!session?.flow) return answerCallback(env, query.id);

  if (data.startsWith("audio:")) {
    session.data.audio = toggle(session.data.audio || [], data.slice(6));
    await putSession(userId, session, env);
    return answerCallback(env, query.id, session.data.audio.join(", ") || "None");
  }

  if (data === "audio_done") {
    session.step = "genre_desc";
    await putSession(userId, session, env);
    await answerCallback(env, query.id);
    return sendMessage(env, query.message.chat.id, t(lang, "sendGenreDesc"));
  }

  if (data.startsWith("quality:")) {
    const pending = session.pendingFile;
    if (!pending) return answerCallback(env, query.id);
    pending.quality = data.slice(8);
    await addArchivedFile(query.message.chat.id, userId, pending, session, env);
    delete session.pendingFile;
    await putSession(userId, session, env);
    await answerCallback(env, query.id, pending.quality);
    return promptForMoreFiles(query.message.chat.id, lang, env);
  }

  if (data === "review") {
    await answerCallback(env, query.id);
    return showReview(query.message.chat.id, userId, session, env);
  }

  if (data === "publish_confirm") {
    await answerCallback(env, query.id);
    return publishContent(query.message.chat.id, userId, session, env);
  }
}

async function startUser(message, env) {
  const settings = await getSettings(env);
  const lang = await langForUser(message.from.id, env);
  if (settings.languageMode === "choice") {
    const user = await getUser(message.from.id, env);
    if (!user.language) {
      return sendMessage(env, message.chat.id, t("en", "chooseLanguage"), {
        inline_keyboard: [[
          { text: "فارسی", callback_data: "lang:fa" },
          { text: "English", callback_data: "lang:en" }
        ]]
      });
    }
  }
  return sendMessage(env, message.chat.id, helpFor(await roleFor(message.from.id, env)) || t(lang, "savedLanguage"));
}

async function askContentType(message, env) {
  const lang = await langForUser(message.from.id, env);
  return sendMessage(env, message.chat.id, t(lang, "startUpload"), {
    inline_keyboard: [[
      { text: "Movie", callback_data: "type:movie" },
      { text: "Series Parent", callback_data: "type:series_parent" },
      { text: "Episode", callback_data: "type:episode" }
    ]]
  });
}

async function startPublishSession(message, env, contentType, explicitUserId) {
  const userId = explicitUserId || message.from.id;
  const lang = await langForUser(userId, env);
  const session = {
    flow: "publish",
    type: contentType,
    step: contentType === "episode" ? "series_parent" : "poster",
    data: { type: contentType, files: [], audio: [] }
  };
  await putSession(userId, session, env);
  const prompt = contentType === "episode" ? t(lang, "seriesParentAsk") : t(lang, "sendPoster");
  return sendMessage(env, message.chat.id, prompt);
}

async function continuePublishWizard(message, session, env, skipped = false) {
  const userId = message.from.id;
  const chatId = message.chat.id;
  const lang = await langForUser(userId, env);
  const data = session.data;

  if (session.pendingFile) {
    return sendMessage(env, chatId, t(lang, "pickQuality"), qualityKeyboard());
  }

  switch (session.step) {
    case "series_parent":
      data.parentId = (message.text || "").trim();
      session.step = "season";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "seasonAsk"));
    case "season":
      data.season = (message.text || "").trim();
      session.step = "episode";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "episodeAsk"));
    case "episode":
      data.episode = (message.text || "").trim();
      session.step = "poster";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "sendPoster"));
    case "poster": {
      const photo = largestPhoto(message.photo);
      if (!photo) return sendMessage(env, chatId, t(lang, "sendPoster"));
      data.posterFileId = photo.file_id;
      session.step = "title";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "sendTitle"));
    }
    case "title":
      data.title = message.text || "";
      session.step = "english_title";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "sendEnglishTitle"));
    case "english_title":
      data.englishTitle = skipped ? "" : (message.text || "");
      session.step = "year";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "sendYear"));
    case "year":
      data.year = message.text || "";
      session.step = "audio";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "chooseAudio"), audioKeyboard());
    case "genre_desc":
      data.genreDesc = message.text || "";
      session.step = "imdb";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "sendImdb"));
    case "imdb":
      data.imdb = skipped ? "" : (message.text || "");
      session.step = "duration";
      await putSession(userId, session, env);
      return sendMessage(env, chatId, t(lang, "sendDuration"));
    case "duration":
      data.duration = skipped ? "" : (message.text || "");
      session.step = "files";
      await putSession(userId, session, env);
      return promptForMoreFiles(chatId, lang, env);
    case "files":
      return handleFileUpload(message, session, env);
  }
}

async function handleFileUpload(message, session, env) {
  const media = extractMedia(message);
  const lang = await langForUser(message.from.id, env);
  if (!media) return promptForMoreFiles(message.chat.id, lang, env);

  const archived = {
    ...media,
    sourceChatId: message.chat.id,
    sourceMessageId: message.message_id,
    sizeLabel: formatBytes(media.fileSize),
    audio: session.data.audio || []
  };

  if (!archived.quality) {
    session.pendingFile = archived;
    await putSession(message.from.id, session, env);
    return sendMessage(env, message.chat.id, t(lang, "pickQuality"), qualityKeyboard());
  }

  await addArchivedFile(message.chat.id, message.from.id, archived, session, env);
  await putSession(message.from.id, session, env);
  return promptForMoreFiles(message.chat.id, lang, env);
}

async function addArchivedFile(chatId, userId, file, session, env) {
  const archivedMessage = await archiveMediaToDatabaseChannel(file, env);
  const id = crypto.randomUUID();
  const stored = {
    id,
    kind: file.kind,
    fileId: file.fileId,
    fileName: file.fileName || "",
    fileSize: file.fileSize || 0,
    sizeLabel: file.sizeLabel || formatBytes(file.fileSize),
    quality: file.quality,
    audio: file.audio || [],
    dbChatId: env.DB_CHANNEL_ID,
    dbMessageId: archivedMessage.result?.message_id,
    createdAt: new Date().toISOString()
  };
  session.data.files.push(stored);
  await env.BOT_KV.put(`file:${id}`, JSON.stringify(stored));
  await sendMessage(env, chatId, `Saved: ${stored.quality} ${stored.sizeLabel}`);
}

async function archiveMediaToDatabaseChannel(file, env) {
  const method = file.kind === "video" ? "sendVideo" : "sendDocument";
  return telegram(env, method, {
    chat_id: env.DB_CHANNEL_ID,
    [file.kind]: file.fileId
  });
}

async function showReview(chatId, userId, session, env) {
  const lang = await langForUser(userId, env);
  const caption = await renderCaption(session.data, env);
  await sendPhoto(env, chatId, session.data.posterFileId, caption, downloadKeyboard(session.data.files, env));
  return sendMessage(env, chatId, t(lang, "review"), {
    inline_keyboard: [[{ text: t(lang, "publish"), callback_data: "publish_confirm" }]]
  });
}

async function publishContent(chatId, userId, session, env) {
  const lang = await langForUser(userId, env);
  const id = crypto.randomUUID();
  const entry = {
    id,
    ...session.data,
    createdBy: userId,
    createdAt: new Date().toISOString()
  };
  await env.BOT_KV.put(`content:${id}`, JSON.stringify(entry));

  if (entry.type === "series_parent") {
    await env.BOT_KV.put(`series:${id}`, JSON.stringify(entry));
  }

  const caption = await renderCaption(entry, env);
  await sendPhoto(env, env.MAIN_CHANNEL_ID, entry.posterFileId, caption, downloadKeyboard(entry.files, env));
  await clearSession(userId, env);
  return sendMessage(env, chatId, `${t(lang, "published")}\nID: ${id}`);
}

async function serveDeepLinkedFile(message, fileId, env) {
  const lang = await langForUser(message.from.id, env);
  const file = await getJson(env, `file:${fileId}`);
  if (!file) return sendMessage(env, message.chat.id, t(lang, "fileMissing"));

  const joined = await isMainChannelMember(message.from.id, env);
  if (!joined) {
    return sendMessage(env, message.chat.id, t(lang, "needJoin"), {
      inline_keyboard: [[
        { text: t(lang, "join"), url: channelUrl(env) },
        { text: t(lang, "retry"), url: `https://t.me/${env.BOT_USERNAME}?start=file_${fileId}` }
      ]]
    });
  }

  if (file.dbMessageId) {
    return telegram(env, "copyMessage", {
      chat_id: message.chat.id,
      from_chat_id: file.dbChatId,
      message_id: file.dbMessageId
    });
  }

  const method = file.kind === "video" ? "sendVideo" : "sendDocument";
  return telegram(env, method, { chat_id: message.chat.id, [file.kind]: file.fileId });
}

async function runBroadcast(message, session, env) {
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
      // Telegram rejects blocked users; keep broadcasting to the rest.
    }
  }
  await clearSession(message.from.id, env);
  const lang = await langForUser(message.from.id, env);
  return sendMessage(env, message.chat.id, `${t(lang, "broadcastDone")} (${sent}/${users.length})`);
}

async function changeRole(message, rawId, action, env) {
  const id = Number(rawId);
  if (!Number.isFinite(id)) return sendMessage(env, message.chat.id, "Usage: command <telegram_user_id>");
  const settings = await getSettings(env);
  settings.admins ||= [];
  settings.publishers ||= [];

  if (action === "addAdmin") settings.admins = unique([...settings.admins, id]);
  if (action === "removeAdmin") settings.admins = settings.admins.filter((x) => x !== id);
  if (action === "addPublisher") settings.publishers = unique([...settings.publishers, id]);
  if (action === "removePublisher") settings.publishers = settings.publishers.filter((x) => x !== id);

  await putSettings(settings, env);
  return sendMessage(env, message.chat.id, "Role updated.");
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
  const lang = await langForUser(message.from.id, env);
  return sendMessage(env, message.chat.id, t(lang, "unauthorized"));
}

async function getSettings(env) {
  const existing = await getJson(env, "settings");
  return {
    languageMode: env.DEFAULT_LANGUAGE_MODE || "choice",
    admins: [],
    publishers: [],
    template: DEFAULT_TEMPLATE,
    ...existing
  };
}

function putSettings(settings, env) {
  return env.BOT_KV.put("settings", JSON.stringify(settings));
}

async function getUser(userId, env) {
  return getJson(env, `user:${userId}`, {});
}

async function updateUser(userId, patch, env) {
  const user = await getUser(userId, env);
  await env.BOT_KV.put(`user:${userId}`, JSON.stringify({ ...user, ...patch }));
}

async function recordUser(from, env) {
  const user = await getUser(from.id, env);
  await env.BOT_KV.put(`user:${from.id}`, JSON.stringify({
    ...user,
    id: from.id,
    firstName: from.first_name,
    lastName: from.last_name,
    username: from.username,
    updatedAt: new Date().toISOString()
  }));
  const users = await getJson(env, "users:index", []);
  if (!users.map(String).includes(String(from.id))) {
    users.push(from.id);
    await env.BOT_KV.put("users:index", JSON.stringify(users));
  }
}

async function langForUser(userId, env) {
  const settings = await getSettings(env);
  if (settings.languageMode === "fa" || settings.languageMode === "en") return settings.languageMode;
  const user = await getUser(userId, env);
  return user.language || "en";
}

async function putSession(userId, session, env) {
  await env.BOT_KV.put(`session:${userId}`, JSON.stringify(session), { expirationTtl: SESSION_TTL });
}

async function getSession(userId, env) {
  return getJson(env, `session:${userId}`);
}

async function clearSession(userId, env) {
  await env.BOT_KV.delete(`session:${userId}`);
}

async function getJson(env, key, fallback = null) {
  const raw = await env.BOT_KV.get(key);
  return raw ? JSON.parse(raw) : fallback;
}

async function renderCaption(entry, env) {
  const settings = await getSettings(env);
  const titleLine = entry.englishTitle ? `${entry.title} (${entry.englishTitle})` : entry.title;
  const genreDesc = splitFirstLine(entry.genreDesc || "");
  const replacements = {
    title: escapeHtml(entry.title || ""),
    english_title: escapeHtml(entry.englishTitle || ""),
    title_line: escapeHtml(titleLine || ""),
    type: escapeHtml(entry.type || ""),
    type_label: escapeHtml(typeLabel(entry)),
    year: escapeHtml(entry.year || "-"),
    audio: escapeHtml((entry.audio || []).join(", ") || "-"),
    genres: escapeHtml(genreDesc.first || "-"),
    description: escapeHtml(genreDesc.rest || entry.genreDesc || "-"),
    imdb: escapeHtml(entry.imdb || "-"),
    duration: escapeHtml(entry.duration || "-"),
    season: escapeHtml(entry.season || ""),
    episode: escapeHtml(entry.episode || "")
  };
  return (settings.template || DEFAULT_TEMPLATE).replace(/\{(\w+)\}/g, (_, key) => replacements[key] ?? "");
}

function typeLabel(entry) {
  if (entry.type === "episode") return `Series S${entry.season || "?"}E${entry.episode || "?"}`;
  if (entry.type === "series_parent") return "Series";
  return "Movie";
}

function downloadKeyboard(files, env) {
  const rows = (files || []).map((file) => [{
    text: `${file.quality || "File"} ${file.sizeLabel || ""}`.trim(),
    url: `https://t.me/${env.BOT_USERNAME}?start=file_${file.id}`
  }]);
  return rows.length ? { inline_keyboard: rows } : undefined;
}

function audioKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "Dubbed", callback_data: "audio:Dubbed" },
        { text: "Subtitled", callback_data: "audio:Subtitled" }
      ],
      [
        { text: "Original", callback_data: "audio:Original" },
        { text: "Done", callback_data: "audio_done" }
      ]
    ]
  };
}

function qualityKeyboard() {
  return {
    inline_keyboard: [[
      { text: "480p", callback_data: "quality:480p" },
      { text: "720p", callback_data: "quality:720p" },
      { text: "1080p", callback_data: "quality:1080p" },
      { text: "4K", callback_data: "quality:4K" }
    ]]
  };
}

async function promptForMoreFiles(chatId, lang, env) {
  return sendMessage(env, chatId, t(lang, "sendFiles"), {
    inline_keyboard: [[{ text: t(lang, "reviewButton"), callback_data: "review" }]]
  });
}

function extractMedia(message) {
  if (message.video) {
    return {
      kind: "video",
      fileId: message.video.file_id,
      fileSize: message.video.file_size,
      fileName: message.video.file_name,
      quality: message.video.height ? `${message.video.height}p` : null
    };
  }
  if (message.document) {
    return {
      kind: "document",
      fileId: message.document.file_id,
      fileSize: message.document.file_size,
      fileName: message.document.file_name,
      quality: detectQuality(message.document.file_name || "")
    };
  }
  return null;
}

function detectQuality(fileName) {
  const match = fileName.match(/\b(2160p|4k|1080p|720p|480p|360p)\b/i);
  if (!match) return null;
  return match[1].toLowerCase() === "4k" ? "4K" : match[1].toLowerCase();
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
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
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

function channelUrl(env) {
  if (env.MAIN_CHANNEL_URL) return env.MAIN_CHANNEL_URL;
  const value = String(env.MAIN_CHANNEL_ID || "");
  if (value.startsWith("@")) return `https://t.me/${value.slice(1)}`;
  return "https://t.me/";
}

async function sendMessage(env, chatId, text, replyMarkup) {
  return telegram(env, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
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
  if (!payload.ok) throw new Error(`Telegram ${method} failed: ${JSON.stringify(payload)}`);
  return payload;
}

function stripUndefined(value) {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));
}

function splitFirstLine(text) {
  const [first, ...rest] = text.split(/\r?\n/);
  return { first: first || "", rest: rest.join("\n").trim() };
}

function toggle(values, value) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function unique(values) {
  return [...new Set(values)];
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function t(lang, key) {
  return I18N[lang]?.[key] || I18N.en[key] || key;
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

function helpFor(role) {
  const common = "/start - start bot\n/cancel - cancel current wizard";
  if (role === "owner") {
    return `${common}\n/upload - publish content\n/new_series - create parent series\n/add_episode - add episode\n/broadcast - message users\n/setlang fa|en|choice\n/settemplate ...\n/addadmin id\n/removeadmin id\n/addpublisher id\n/removepublisher id`;
  }
  if (role === "admin") {
    return `${common}\n/upload - publish content\n/new_series - create parent series\n/add_episode - add episode\n/broadcast - message users\n/setlang fa|en|choice\n/settemplate ...\n/addpublisher id\n/removepublisher id`;
  }
  if (role === "publisher") {
    return `${common}\n/upload - publish content\n/new_series - create parent series\n/add_episode - add episode`;
  }
  return common;
}
