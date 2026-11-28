// Exit code 0 if this Node.js is new enough (needs the built-in SQLite, Node 22.13+).
const [a, b] = process.versions.node.split('.').map(Number);
const ok = a > 22 || (a === 22 && b >= 13);
console.log(ok ? 'Node ' + process.versions.node + ' is OK' : 'Node ' + process.versions.node + ' is too old');
process.exit(ok ? 0 : 1);
