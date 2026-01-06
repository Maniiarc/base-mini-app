const https = require('https');

// URL to check
const url = 'https://api.farcaster.xyz/miniapps/hosted-manifest/019ac7eb-f734-895e-de3f-bb3301e401e8';

https.get(url, (res) => {
  console.log('Status Code:', res.statusCode);
  console.log('Headers:', res.headers);
  
  let data = '';
  
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log('Response Body:');
    console.log(data);
  });
}).on('error', (err) => {
  console.log('Error:', err.message);
});
