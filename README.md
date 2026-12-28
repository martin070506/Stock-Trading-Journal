# Stock Notebook

A private trading journal that runs in your browser. Log each stock trade with its prices, your reason for entering and a screenshot of the chart. Browse and filter everything in one table. If you like, let an AI model review your decisions.

There is nothing to install and no account to create.

![The trades table, with made-up trades](docs/trades.png)

## Get started

1. On this project's GitHub page, press the green **Code** button, then **Download ZIP**.
2. Open your Downloads folder and unzip the file. On Windows, right-click it and choose **Extract All**. On a Mac, double-click it.
3. Open the unzipped folder and double-click **index.html**.

The app opens in your browser. Chrome and Edge work best. On Windows, unzip the file first: the app does not work from inside the ZIP.

Use the app in one tab at a time, and always in the same browser.

## Log a trade

Press **Add trade**. Start typing a ticker or company name and pick it from the list. Fill in your entry price, stop loss and reason, then add a screenshot of the chart. You can choose a file, drag it in, or paste it with Ctrl+V.

When you exit, click the trade in the table and press **Close trade**. The app then works out your profit or loss.

## Back up your trades

**Your trades are stored only in this browser on this computer. Clearing your browser data deletes them.** Make a backup regularly:

1. Open **Settings** and press **Export backup**.
2. Keep the downloaded file somewhere safe, such as a USB stick or a cloud folder.

To restore a backup, or to move to another computer or browser, open **Settings**, press **Import backup** and choose the file. This replaces the trades that are in the app at that moment.

A backup contains your trades, charts and reviews. It does not contain your API keys.

## Turn on AI reviews (optional)

Reviews use your own account with Anthropic (Claude), OpenAI (ChatGPT) or Google (Gemini). They usually charge a small amount per request. A normal chat subscription does not include this.

1. Open **Settings** and choose a provider.
2. Follow the **Get a key** link, sign in and create an API key.
3. Paste the key and press **Save key**, then **Test key**.
4. Open **Review trades**, select trades and press the send button. The app shows how many requests it will make before you send anything.

Your key is stored unencrypted in this browser, and other local HTML files opened in the same browser may be able to read it. Set a spending limit on the provider's website.

![An AI review, with made-up trades](docs/review.png)

Reviews are feedback on past decisions. They can be wrong, and they are not financial advice.

## What uses the internet

The journal works fully offline. Only two features go online:

| Feature | What is sent | To whom |
|---|---|---|
| Company logos | The tickers you look up or have logged | [Elbstream](https://elbstream.com) |
| AI reviews | The trades and chart images you select, only when you press send | The provider you chose |

## Update to a new version

Export a backup first. Then download and unzip the new version, and open its `index.html` in the same browser. In Chrome and Edge your trades appear by themselves. If they do not, import your backup.

## For developers

Plain HTML, CSS and JavaScript, with no build step.

- Open `tests/index.html` to run the tests.
- Run `node tools/build-tickers.mjs` to refresh the ticker list.

The app includes [sql.js](https://github.com/sql-js/sql.js) under its own [licence](vendor/sql.js/LICENSE).
