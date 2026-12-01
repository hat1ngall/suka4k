// Keep only the current screen in a private bot conversation. Saving message
// IDs (not their contents) lets cleanup continue after a restart.
export async function showChatScreen(telegram, state, message, callback, replies) {
  state.screens ||= {};
  const chatId = message.chat.id;
  const previous = new Set(state.screens[chatId] || []);
  if (callback) previous.add(message.message_id);
  const sent = [];
  try {
    for (const reply of replies) {
      let result;
      if (reply.photo) {
        try {
          result = await telegram('sendPhoto', {chat_id: chatId, photo: reply.photo, caption: reply.text.slice(0,1024), reply_markup: reply.reply_markup});
        } catch {
          const {photo, ...textReply} = reply;
          result = await telegram('sendMessage', {chat_id: chatId, ...textReply});
        }
      } else result = await telegram('sendMessage', {chat_id: chatId, ...reply});
      sent.push(result.message_id);
    }
  } catch (error) {
    // Keep references to partially sent screens so the next navigation can
    // clean them, while preserving the previous usable screen on failure.
    state.screens[chatId] = [...previous, ...sent];
    throw error;
  }
  state.screens[chatId] = sent;
  for (const messageId of previous) {
    if (!sent.includes(messageId)) await telegram('deleteMessage', {chat_id: chatId, message_id: messageId}).catch(() => {});
  }
}
