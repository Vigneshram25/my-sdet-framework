// Runs the Postman collection with credentials from .env (never hardcoded).
// .cjs = plain CommonJS JavaScript: Node runs it directly, no TypeScript build needed.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const newman = require('newman');

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`❌ Missing ${name} in .env`);
    process.exit(1);
  }
  return value;
}

newman.run(
  {
    collection: require('../postman/restful-booker.postman_collection.json'),
    envVar: [
      { key: 'baseUrl', value: required('API_BASE_URL') }, // same URL source as Playwright
      { key: 'username', value: required('BOOKER_USER') },
      { key: 'password', value: required('BOOKER_PASSWORD') },
    ],
    reporters: ['cli', 'junit'],
    reporter: { junit: { export: path.resolve(__dirname, '../reports/newman-junit.xml') } },
  },
  (err, summary) => {
    if (err) {
      console.error(err);
      process.exitCode = 1;
      return;
    }
    const failures = summary.run.failures.length;
    console.log(failures ? `❌ ${failures} Postman assertion(s) failed` : '✅ All Postman tests passed');
    process.exitCode = failures ? 1 : 0; // non-zero = CI marks the build red
  },
);
