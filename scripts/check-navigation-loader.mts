// Checks the full-screen loader shown during page navigation (components/PathnameKey.tsx) in a real browser:
// a link opened in a new tab must leave the page alone, a plain click must still show the loader, and a
// navigation that never finishes must not leave the page covered. Needs the site running, no database.
//
//   node scripts/check-navigation-loader.mts [http://localhost:3000]
import { chromium, type Page } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:3000';
const START = '/custom-adjustments';
const STUCK_LIMIT = 15_000; // a stuck navigation must have given the page back by now

const browser = await chromium.launch();
let failed = 0;

function check(name: string, ok: boolean) {
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok) failed++;
}

const overlay = (page: Page) => page.locator('div.fixed.inset-0.bg-black');
const reaches = (page: Page, state: 'visible' | 'detached', timeout: number) =>
	overlay(page).waitFor({ state, timeout }).then(() => true, () => false);
const homeLink = (page: Page) => page.getByRole('link', { name: 'CBB Composite home' });

// A fresh page whose in-app requests for the home page wait until release() is called
async function openPage() {
	const context = await browser.newContext();
	const page = await context.newPage();
	let release = () => {};
	const released = new Promise<void>(resolve => (release = resolve));
	await page.route(
		url => url.pathname === '/' && url.searchParams.has('_rsc'),
		async route => {
			await released;
			await route.continue().catch(() => {}); // the page may be closed by now
		}
	);
	await page.goto(base + START, { waitUntil: 'load' });
	// Links work without JavaScript too, so wait until React has taken over the page
	await page.waitForFunction(() => Object.keys(document.querySelector('header a') ?? {}).some(k => k.startsWith('__reactProps')));
	return { context, page, release };
}

// ControlOrMeta is the new-tab key: Cmd on a Mac, Ctrl elsewhere (where Cmd+click is a normal click)
async function checkNewTab(modifier: 'ControlOrMeta' | 'Shift' | 'Alt') {
	const { context, page } = await openPage();
	await homeLink(page).click({ modifiers: [modifier] });
	await page.waitForTimeout(1000);
	check(`${modifier}+click leaves the page uncovered`, (await overlay(page).count()) === 0 && new URL(page.url()).pathname === START);
	await context.close();
}

async function checkPlainClick() {
	const { context, page, release } = await openPage();
	await homeLink(page).click();
	check('plain click shows the loader', await reaches(page, 'visible', 3000));
	release();
	await page.waitForURL(base + '/');
	check('loader goes away on the new page', await reaches(page, 'detached', 3000));
	await context.close();
}

async function checkStuckNavigation() {
	const { context, page } = await openPage();
	await homeLink(page).click();
	const shown = await reaches(page, 'visible', 3000);
	const gone = await reaches(page, 'detached', STUCK_LIMIT);
	check('a navigation that never finishes gives the page back', shown && gone && new URL(page.url()).pathname === START);
	await context.close();
}

await Promise.all([
	checkNewTab('ControlOrMeta'),
	checkNewTab('Shift'),
	checkNewTab('Alt'),
	checkPlainClick(),
	checkStuckNavigation()
]);

await browser.close();
process.exit(failed ? 1 : 0);
