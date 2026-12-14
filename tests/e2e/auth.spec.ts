import { expect, test, type Page, type Route } from '@playwright/test';

type RequestBody = Record<string, unknown>;

type CapturedRequests = {
  register: RequestBody[];
  verifyEmail: RequestBody[];
  passwordResetRequest: RequestBody[];
  passwordReset: RequestBody[];
  login: RequestBody[];
};

async function respond(route: Route, status: number, body: unknown) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function mockApi(page: Page, billingStatus: RequestBody = { plan: 'free', monthlyPriceCents: 2500, subscription: null, configured: false }): Promise<CapturedRequests> {
  const captured: CapturedRequests = {
    register: [],
    verifyEmail: [],
    passwordResetRequest: [],
    passwordReset: [],
    login: [],
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (!path.startsWith('/api/')) return route.continue();
    const body = request.postData() ? (request.postDataJSON() as RequestBody) : null;

    if (path === '/api/auth/me') {
      return respond(route, 401, { error: 'Não autenticado.' });
    }

    if (path === '/api/auth/register') {
      if (body) captured.register.push(body);
      return respond(route, 201, { verificationRequired: true, email: body?.email });
    }

    if (path === '/api/auth/verify-email') {
      if (body) captured.verifyEmail.push(body);
      return respond(route, 200, { ok: true });
    }

    if (path === '/api/auth/password-reset/request') {
      if (body) captured.passwordResetRequest.push(body);
      return respond(route, 202, { message: 'Se houver uma conta, enviaremos instruções.' });
    }

    if (path === '/api/auth/password-reset') {
      if (body) captured.passwordReset.push(body);
      return respond(route, 200, { ok: true });
    }

    if (path === '/api/auth/login') {
      if (body) captured.login.push(body);
      if (body?.password === 'senha-incorreta') {
        return respond(route, 401, { error: 'E-mail ou senha incorretos.' });
      }
      return respond(route, 200, {
        user: {
          id: 'user-e2e',
          name: 'Kennedy Teste',
          email: 'kennedy@example.test',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      });
    }

    if (path === '/api/billing/status') {
      return respond(route, 200, billingStatus);
    }

    if (/^\/api\/(transactions|goals|cards)$/.test(path) && request.method() === 'GET') {
      return respond(route, 200, { items: [] });
    }

    return respond(route, 404, { error: `Rota de teste não simulada: ${path}` });
  });

  return captured;
}

test('cadastro exige aceite e leva à confirmação do e-mail', async ({ page }) => {
  const captured = await mockApi(page);
  await page.goto('/criar-conta');

  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana de Teste');
  await page.getByRole('textbox', { name: 'E-mail' }).fill('ana@example.test');
  await page.getByRole('textbox', { name: 'Senha', exact: true }).fill('senha-segura-123');
  await page.getByRole('textbox', { name: 'Confirmar senha' }).fill('senha-segura-123');
  await page.getByRole('button', { name: 'Criar conta' }).click();

  await expect(page.getByRole('alert')).toBeVisible();
  expect(captured.register).toHaveLength(0);

  await page.getByRole('checkbox').nth(1).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();

  await expect(page).toHaveURL(/\/verificar-email$/);
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'E-mail' })).toHaveValue('ana@example.test');
  expect(captured.register[0]).toMatchObject({
    name: 'Ana de Teste',
    email: 'ana@example.test',
    acceptTerms: true,
  });
});

test('confirma e-mail a partir do token no fragmento sem mantê-lo na URL', async ({ page }) => {
  const captured = await mockApi(page);
  await page.goto('/verificar-email#token-de-teste');

  await expect(page.getByText('E-mail confirmado. Agora entre com sua conta para acessar o FinanSmart AI.')).toBeVisible();
  await expect(page).toHaveURL(/\/verificar-email$/);
  expect(captured.verifyEmail).toEqual([{ token: 'token-de-teste' }]);
});

test('pedido de recuperação mostra sempre a confirmação genérica', async ({ page }) => {
  const captured = await mockApi(page);
  await page.goto('/esqueci-senha');

  await page.getByRole('textbox', { name: 'E-mail da conta' }).fill('ana@example.test');
  await page.getByRole('button', { name: 'Enviar instruções' }).click();

  await expect(page.getByRole('status')).toContainText('Se houver uma conta verificada com esse endereço');
  expect(captured.passwordResetRequest).toEqual([{ email: 'ana@example.test' }]);
});

test('redefine a senha usando o token e remove o fragmento da URL', async ({ page }) => {
  const captured = await mockApi(page);
  await page.goto('/redefinir-senha#token-de-recuperacao');

  await page.getByRole('textbox', { name: 'Nova senha', exact: true }).fill('nova-senha-segura');
  await page.getByRole('textbox', { name: 'Confirmar nova senha' }).fill('nova-senha-segura');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();

  await expect(page.getByRole('status')).toContainText('Senha alterada.');
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  expect(captured.passwordReset).toEqual([{ token: 'token-de-recuperacao', password: 'nova-senha-segura' }]);
});

test('login encaminha ao dashboard e apresenta erros de credenciais', async ({ page }) => {
  const captured = await mockApi(page);
  await page.goto('/entrar');

  await page.getByRole('textbox', { name: 'E-mail' }).fill('kennedy@example.test');
  await page.getByRole('textbox', { name: 'Senha' }).fill('senha-incorreta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('E-mail ou senha incorretos');

  await page.getByRole('textbox', { name: 'Senha' }).fill('senha-segura-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: /Kennedy/ })).toBeVisible();
  expect(captured.login).toHaveLength(2);
});

test('configurações mostram o plano Free e não oferecem checkout sem credenciais', async ({ page }) => {
  await mockApi(page);
  await page.goto('/entrar');
  await page.getByRole('textbox', { name: 'E-mail' }).fill('kennedy@example.test');
  await page.getByRole('textbox', { name: 'Senha' }).fill('senha-segura-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/');

  await page.getByRole('link', { name: 'Configurações' }).click();
  await expect(page.getByText('Plano atual: Free')).toBeVisible();
  await expect(page.getByText('A cobrança ainda não foi configurada pelo administrador.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Assinar Pro/ })).toHaveCount(0);
});

test('cliente Free encontra a oferta Pro no dashboard e compara os planos', async ({ page }) => {
  await mockApi(page, { plan: 'free', monthlyPriceCents: 2500, subscription: null, configured: true });
  await page.goto('/entrar');
  await page.getByRole('textbox', { name: 'E-mail' }).fill('kennedy@example.test');
  await page.getByRole('textbox', { name: 'Senha' }).fill('senha-segura-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/');

  await expect(page.getByRole('heading', { name: 'Conheça o plano Pro' })).toBeVisible();
  await expect(page.getByText(/Free inclui 4 consultas mensais/)).toBeVisible();
  await page.getByRole('link', { name: 'Ver planos' }).click();
  await expect(page).toHaveURL('/planos');
  await expect(page.getByRole('heading', { name: 'Planos', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pro', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Assinar Pro por/ })).toBeVisible();
});

test('páginas legais públicas podem ser abertas sem autenticação', async ({ page }) => {
  await mockApi(page);
  await page.goto('/privacidade');
  await expect(page.getByRole('heading', { name: 'Política de Privacidade' })).toBeVisible();

  await page.getByRole('link', { name: 'Termos', exact: true }).click();
  await expect(page).toHaveURL(/\/termos$/);
  await expect(page.getByRole('heading', { name: 'Termos de Uso' })).toBeVisible();
});
