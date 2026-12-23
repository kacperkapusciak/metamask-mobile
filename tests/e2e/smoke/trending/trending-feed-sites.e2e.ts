// Ported from tests/smoke-appium/trending/trending-feed-sites.spec.ts
import { test } from '../../support/test.ts';
import { SmokeWalletPlatform } from '../../../tags.js';
import { loginToAppPlaywright } from '../../../flows/wallet.flow.js';
import FixtureBuilder from '../../../framework/fixtures/FixtureBuilder.js';
import { withFixtures } from '../../../framework/fixtures/FixtureHelper.js';
import TrendingView from '../../../page-objects/Trending/TrendingView.js';
import { TrendingViewSelectorsText } from '../../../locators/Trending/TrendingView.selectors.js';
import { trendingFeedMock } from '../../../smoke-appium/trending/trending-feed.mock.js';

const SECTION = TrendingViewSelectorsText.SECTION_SITES;
const SECTION_HEADER = 'Popular';

test.describe(SmokeWalletPlatform('Trending Feed - Sites'), () => {
  test('Sites: view all', async ({ driver: _driver, currentDeviceDetails }) => {
    await withFixtures(
      {
        fixture: new FixtureBuilder().withDetectedGeolocation('AR').build(),
        restartDevice: true,
        currentDeviceDetails,
        testSpecificMock: trendingFeedMock,
      },
      async () => {
        await loginToAppPlaywright({ scenarioType: 'e2e' });

        await TrendingView.tapTrendingTab();
        await TrendingView.navigateToSectionTab(SECTION);
        await TrendingView.verifySectionHeaderInFeed(SECTION_HEADER);

        await TrendingView.tapViewAll(SECTION);
        await TrendingView.verifySectionHeaderInFullView(SECTION);
        await TrendingView.tapBackFromFullView(SECTION);
        await TrendingView.verifyFeedVisible();

        await TrendingView.navigateToSectionTab(SECTION);
        await TrendingView.verifySiteVisible('Uniswap');
      },
    );
  });
});
