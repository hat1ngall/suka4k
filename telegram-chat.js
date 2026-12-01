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
      const result = await telegram('sendMessage', {chat_id: chatId, ...reply});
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
