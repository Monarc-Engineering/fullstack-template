// preload.ts provides offlinePage; main.ts knows which page to load again.
const retry = () => window.offlinePage.retry()
document.getElementById('retry').addEventListener('click', retry)
addEventListener('online', retry)
