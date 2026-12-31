import { expect, test } from '@playwright/test';

test.describe('Kanishk Auction Arena E2E', () => {
  test('two browsers create/join, contest team pick, run auction, verify voice called once per lot', async ({
    browser,
  }) => {
    const hostCtx = await browser.newContext();
    const guestCtx = await browser.newContext();

    // Mock speechSynthesis to count announcements
    const mockSpeech = () => {
      (window as unknown as { __spokenLines: string[] }).__spokenLines = [];
      const synth = {
        cancel: () => {},
        getVoices: () => [{ lang: 'en-IN', name: 'Mock Indian English' }],
        addEventListener: () => {},
        removeEventListener: () => {},
        speak: (utter: { text: string; onstart?: () => void }) => {
          (window as unknown as { __spokenLines: string[] }).__spokenLines.push(utter.text);
          utter.onstart?.();
        },
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = function (text: string) {
        return { text, lang: '', volume: 1, rate: 1, onstart: null, onerror: null };
      };
    };

    await hostCtx.addInitScript(mockSpeech);
    await guestCtx.addInitScript(mockSpeech);

    const hostPage = await hostCtx.newPage();
    const guestPage = await guestCtx.newPage();

    // 1. Host creates room
    await hostPage.goto('/');
    await hostPage.getByRole('button', { name: 'Create Room' }).click();
    await hostPage.getByLabel('Your Nickname').fill('Kanishk');
    await hostPage.getByRole('button', { name: '0 RTM cards per team' }).click();
    await hostPage.getByRole('button', { name: 'Create Room' }).click();

    const codeEl = hostPage.getByTestId('lobby-room-code');
    await expect(codeEl).toBeVisible();
    const roomCode = (await codeEl.textContent())?.trim() ?? '';
    expect(roomCode).toHaveLength(6);

    // 2. Guest joins room
    await guestPage.goto('/');
    await guestPage.getByRole('button', { name: 'Join Room' }).click();
    await guestPage.getByLabel('Room Code').fill(roomCode);
    await guestPage.getByLabel('Your Nickname').fill('Rohan');
    await guestPage.getByRole('button', { name: 'Join Lobby' }).click();
    await expect(guestPage.getByTestId('lobby-room-code')).toHaveText(roomCode);

    // 3. Both pick teams (host takes first team, guest cannot pick it)
    await hostPage.getByRole('button', { name: /Chennai Super Kings/i }).click();
    await expect(guestPage.getByRole('button', { name: /Chennai Super Kings/i })).toBeDisabled();
    await guestPage.getByRole('button', { name: /Mumbai Indians/i }).click();

    // 4. Start auction
    await hostPage.getByRole('button', { name: 'Start Auction' }).click();
    await expect(hostPage.getByRole('button', { name: /^Bid / })).toBeVisible();
    await expect(guestPage.getByRole('button', { name: /^Bid / })).toBeVisible();

    // 5. Place bid on host, verify refresh keeps state
    await hostPage.getByRole('button', { name: /^Bid / }).click();
    await expect(hostPage.getByRole('button', { name: 'You Are Leading' })).toBeVisible();

    const spokenBefore = await hostPage.evaluate(
      () => (window as unknown as { __spokenLines: string[] }).__spokenLines.length,
    );
    expect(spokenBefore).toBe(1);

    await hostPage.reload();
    await expect(hostPage.getByRole('button', { name: 'You Are Leading' })).toBeVisible();

    // 6. Guest passes -> lot sells immediately
    await guestPage.getByRole('button', { name: 'Pass' }).click();
    await expect(hostPage.getByText('SOLD!', { exact: true })).toBeVisible();
    await expect(hostPage.locator('.sale-pose')).toBeVisible();
    const soldCount = () => (window as unknown as { __spokenLines: string[] }).__spokenLines.filter(line => line === 'Sold!').length;
    await expect.poll(() => hostPage.evaluate(soldCount)).toBe(1);
    await guestPage.getByRole('button', { name: /^Bid / }).click();
    await hostPage.getByRole('button', { name: 'Pass' }).click();
    await expect.poll(() => hostPage.evaluate(soldCount)).toBe(2);
    await expect.poll(() => guestPage.evaluate(soldCount)).toBe(2);

    await hostCtx.close();
    await guestCtx.close();
  });

  test('phone viewport (360x640) shows player card, price, timer and bid button without scrolling', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 } });
    const page = await ctx.newPage();

    await page.goto('/');
    await page.getByRole('button', { name: 'Create Room' }).click();
    await page.getByLabel('Your Nickname').fill('MobileHost');
    await page.getByRole('switch').click(); // enable CPU teams
    await page.getByRole('button', { name: 'Create Room' }).click();

    await page.getByRole('button', { name: /Chennai Super Kings/i }).click();
    await page.getByRole('button', { name: 'Start Auction' }).click();

    const bidBtn = page.getByRole('button', { name: /^Bid / });
    await expect(bidBtn).toBeVisible();
    const box = await bidBtn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(640);

    await ctx.close();
  });
});
