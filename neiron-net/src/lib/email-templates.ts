const baseStyle = `
  body { margin: 0; padding: 0; background: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  .wrap { max-width: 480px; margin: 40px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,.1); }
  .header { background: linear-gradient(135deg, #0ea5e9, #14b8a6); padding: 32px 24px; text-align: center; }
  .header h1 { color: #fff; font-size: 22px; margin: 0; }
  .body { padding: 32px 24px; }
  .body p { color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 16px; }
  .btn { display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #0ea5e9, #14b8a6); color: #fff !important; text-decoration: none; border-radius: 12px; font-weight: 600; font-size: 15px; }
  .link { color: #0ea5e9; word-break: break-all; font-size: 13px; }
  .footer { padding: 16px 24px; text-align: center; color: #94a3b8; font-size: 12px; border-top: 1px solid #e2e8f0; }
`;

function layout(title: string, content: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${baseStyle}</style></head><body>
<div class="wrap">
  <div class="header"><h1>${title}</h1></div>
  <div class="body">${content}</div>
  <div class="footer">&copy; 2026 Нейрон. Все права защищены.</div>
</div></body></html>`;
}

export function verifyEmailTemplate(url: string): string {
  return layout("Подтвердите email", `
    <p>Здравствуйте!</p>
    <p>Вы зарегистрировались на <strong>neiron.net</strong>. Для завершения регистрации подтвердите ваш email:</p>
    <p style="text-align:center;margin:24px 0"><a href="${url}" class="btn">Подтвердить email</a></p>
    <p>Если кнопка не работает, скопируйте ссылку:</p>
    <p><a href="${url}" class="link">${url}</a></p>
    <p>Если вы не регистрировались — просто проигнорируйте это письмо.</p>
  `);
}

export function resetPasswordTemplate(url: string): string {
  return layout("Сброс пароля", `
    <p>Здравствуйте!</p>
    <p>Вы запросили сброс пароля на <strong>neiron.net</strong>. Нажмите кнопку ниже:</p>
    <p style="text-align:center;margin:24px 0"><a href="${url}" class="btn">Сбросить пароль</a></p>
    <p>Если кнопка не работает, скопируйте ссылку:</p>
    <p><a href="${url}" class="link">${url}</a></p>
    <p>Ссылка действительна 1 час. Если вы не запрашивали сброс — проигнорируйте это письмо.</p>
  `);
}
