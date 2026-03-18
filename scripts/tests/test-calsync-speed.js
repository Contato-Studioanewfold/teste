const { performance } = require('perf_hooks');
async function run() {
    const start = performance.now();
    try {
        const res = await fetch('http://localhost:3000/api/calendar-sync');
        const json = await res.json();
        console.log("Sync result:", json);
    } catch (e) {
        console.log("Error:", e.message);
    }
    console.log(`Took ${Math.round(performance.now() - start)}ms`);
}
run();
