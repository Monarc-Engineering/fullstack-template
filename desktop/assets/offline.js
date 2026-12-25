// main.ts passes the address that failed.
const url = new URLSearchParams(location.search).get('url')
if (url) document.getElementById('retry').href = url
addEventListener('online', () => url && location.assign(url))
