const puppeteer = require('puppeteer');

(async () => {
    const browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    
    page.on('console', msg => console.log('BROWSER CONSOLE:', msg.type(), msg.text()));
    page.on('pageerror', error => console.log('BROWSER ERROR:', error.message));
    page.on('response', response => console.log('BROWSER RESPONSE:', response.status(), response.url()));
    page.on('requestfailed', request => console.log('BROWSER REQUEST FAILED:', request.url(), request.failure().errorText));

    // First login
    await page.goto('http://localhost:5110/Auth/Login');
    await page.type('#username', 'HV001');
    await page.type('#password', '123456');
    await page.click('button[type="submit"]');
    
    await page.waitForNavigation();
    
    // Go to student index
    console.log('Navigating to Student Index...');
    await page.goto('http://localhost:5110/Student/Index');
    
    await page.waitForTimeout(2000); // wait for scripts
    
    await browser.close();
})();
