import { isAdminUser } from '../config.js';

export class TelegramBotClient {
  constructor({ botToken, webappUrl, botUsername, appShortName, store, config, onBalanceChange }) {
    this.botToken = botToken;
    this.webappUrl = webappUrl;
    this.botUsername = botUsername;
    this.appShortName = appShortName || 'app';
    this.store = store;
    this.config = config;
    this.onBalanceChange = onBalanceChange;
    this.running = false;
    this.offset = 0;
    this.abortController = null;
  }

  async callApi(method, body) {
    if (!this.botToken) return null;
    const res = await fetch(`https://api.telegram.org/bot${this.botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: this.abortController?.signal,
    });
    return res.json();
  }

  async configureBot() {
    if (!this.botToken) return;
    try {
      await this.callApi('deleteWebhook', { drop_pending_updates: false });
      await this.callApi('setMyCommands', {
        commands: [
          { command: 'start', description: 'Открыть DUDE POKER' },
          { command: 'balance', description: 'Проверить баланс кредитов' },
          { command: 'top', description: 'Таблица лидеров' },
        ],
      });
      if (this.webappUrl && this.webappUrl.startsWith('https://')) {
        await this.callApi('setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: 'Играть',
            web_app: { url: this.webappUrl },
          },
        });
      }
    } catch {
      // Non-fatal; polling continues
    }
  }

  async startPolling() {
    if (!this.botToken || this.running) return;
    this.running = true;
    await this.configureBot();
    this._pollLoop();
  }

  stop() {
    this.running = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  async _pollLoop() {
    while (this.running) {
      try {
        this.abortController = new AbortController();
        const data = await this.callApi('getUpdates', {
          offset: this.offset,
          timeout: 25,
          allowed_updates: ['message'],
        });
        if (data?.ok && Array.isArray(data.result)) {
          for (const update of data.result) {
            this.offset = update.update_id + 1;
            await this.handleUpdate(update);
          }
        }
      } catch (err) {
        if (!this.running) break;
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  async handleUpdate(update) {
    const msg = update?.message;
    if (!msg || !msg.text || !msg.chat?.id) return;

    const chatId = msg.chat.id;
    const text = msg.text.trim();
    const from = msg.from;

    if (text.startsWith('/start')) {
      const parts = text.split(/\s+/);
      const roomCode = parts[1] ? parts[1].toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      const targetUrl = roomCode && this.webappUrl
        ? `${this.webappUrl}${this.webappUrl.includes('?') ? '&' : '?'}startapp=${roomCode}`
        : this.webappUrl;

      const replyMarkup = targetUrl
        ? {
            inline_keyboard: [
              [
                {
                  text: roomCode ? `🃏 Войти за стол ${roomCode}` : '🎰 Открыть Poker & 21',
                  web_app: { url: targetUrl },
                },
              ],
            ],
          }
        : undefined;

      const greeting = roomCode
        ? `🃏 Вас пригласили за игровой стол *${roomCode}*!\n\nНажмите кнопку ниже, чтобы присоединиться к игре.`
        : `🎰 *Poker & Blackjack (21)*\n\n• Техасский Холдем (Кэш и Sit & Go)\n• Классический Блекджек (21)\n• Стартовые *10 000* виртуальных кредитов\n• Открытые столы и закрытые комнаты по ссылке для друзей\n\n_Все кредиты виртуальные и не подлежат обмену на реальные деньги._`;

      await this.callApi('sendMessage', {
        chat_id: chatId,
        text: greeting,
        parse_mode: 'Markdown',
        reply_markup: replyMarkup,
      });
      return;
    }

    if (text.startsWith('/balance') && from?.id) {
      const player = await this.store.getPlayer(`tg_${from.id}`);
      const msgText = player
        ? `💰 Ваш баланс: *${player.balance.toLocaleString('ru-RU')}* кредитов.`
        : 'Вы ещё не заходили в приложение. Нажмите /start, чтобы получить 10 000 стартовых кредитов!';
      await this.callApi('sendMessage', {
        chat_id: chatId,
        text: msgText,
        parse_mode: 'Markdown',
      });
      return;
    }

    if (text.startsWith('/top')) {
      const leaders = await this.store.getLeaderboard(10);
      const lines = leaders.map(
        (l) => `${l.rank}. *${l.name}* — ${l.balance.toLocaleString('ru-RU')}`
      );
      await this.callApi('sendMessage', {
        chat_id: chatId,
        text: lines.length ? `🏆 *Топ игроков*\n\n${lines.join('\n')}` : 'Список лидеров пока пуст.',
        parse_mode: 'Markdown',
      });
      return;
    }

    if (text.startsWith('/give')) {
      const caller = from
        ? { telegramId: String(from.id), username: from.username || '' }
        : null;
      if (!isAdminUser(caller, this.config)) {
        await this.callApi('sendMessage', {
          chat_id: chatId,
          text: '⛔ Нет прав доступа.',
        });
        return;
      }

      const parts = text.split(/\s+/);
      const targetQuery = parts[1];
      const rawAmount = Number(parts[2]);
      const amount = Math.trunc(rawAmount);

      if (!targetQuery || !Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100_000_000) {
        await this.callApi('sendMessage', {
          chat_id: chatId,
          text: 'Использование: `/give @username 10000` (или отрицательное число для списания)',
          parse_mode: 'Markdown',
        });
        return;
      }

      const targetPlayer = await this.store.findPlayerByQuery(targetQuery);
      if (!targetPlayer) {
        await this.callApi('sendMessage', {
          chat_id: chatId,
          text: `Игрок \`${targetQuery}\` не найден. Он должен хотя бы раз открыть мини-приложение.`,
          parse_mode: 'Markdown',
        });
        return;
      }

      const res = await this.store.adjustBalance(
        targetPlayer.id,
        amount,
        amount >= 0 ? 'admin_grant' : 'admin_deduct'
      );
      if (!res.ok) {
        await this.callApi('sendMessage', {
          chat_id: chatId,
          text: `❌ ${res.error}`,
        });
        return;
      }

      this.onBalanceChange?.(res.player.id, res.player.balance);
      const sign = amount > 0 ? `+${amount.toLocaleString('ru-RU')}` : amount.toLocaleString('ru-RU');
      await this.callApi('sendMessage', {
        chat_id: chatId,
        text: `✅ *${res.player.name}* (${sign} кр.)\nНовый баланс: *${res.player.balance.toLocaleString('ru-RU')}* кр.`,
        parse_mode: 'Markdown',
      });
    }
  }
}
