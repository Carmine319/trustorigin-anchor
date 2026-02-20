const fs = require('fs');

fs.writeFileSync('./data/ledger.json', '[]');
fs.writeFileSync('./data/snapshot.json', '{}');

console.log('Files reinitialised correctly.');
