
const { test, expect } = require('@playwright/test');

test.describe('Parcours E2E - BuvetteCampus', () => {
  test('un étudiant recharge sa carte', async ({ page }) => {
    await page.goto('/');

    await page.locator('#email').fill('e2e-recharge@test.tn');
    await page.locator('#amount').fill('10');
    await page.locator('#topup').click();

    await expect(page.locator('#message'))
      .toContainText('Recharge effectuée : 10.00 TND');

    await expect(page.locator('#balance'))
      .toContainText('Solde : 10.00 TND');
  });

  test('un étudiant consulte le solde de sa carte', async ({ page }) => {
    await page.goto('/');

    await page.locator('#email').fill('e2e-solde@test.tn');
    await page.locator('#amount').fill('15');
    await page.locator('#topup').click();

    await expect(page.locator('#balance'))
      .toContainText('Solde : 15.00 TND');

    await page.locator('#show-balance').click();

    await expect(page.locator('#balance'))
      .toContainText('Solde : 15.00 TND');
  });

  test('un étudiant passe une commande', async ({ page }) => {
    await page.goto('/');

    await page.locator('#email').fill('e2e-commande@test.tn');
    await page.locator('#amount').fill('20');
    await page.locator('#topup').click();

    await expect(page.locator('#balance'))
      .toContainText('Solde : 20.00 TND');

    await page.getByLabel('Quantité Sandwich thon').fill('1');
    await page.locator('#order').click();

    await expect(page.locator('#message'))
      .toContainText('Commande');

    await expect(page.locator('#message'))
      .toContainText('confirmée');
  });
});
