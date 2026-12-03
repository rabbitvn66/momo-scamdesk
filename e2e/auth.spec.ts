import { test, expect, type Page } from "@playwright/test";

async function selectWorkspace(page: Page, label: string) {
  // The radio is intentionally sr-only; select it using the visible label as a user would.
  const group = page.getByRole("group", { name: "Chọn không gian đăng nhập", exact: true });
  const choice = group.getByRole("radio", { name: label, exact: true });
  await group.getByText(label, { exact: true }).click();
  await expect(choice).toBeChecked();
}

for (const path of ["/admin", "/admin/drills", "/admin/results", "/admin/audit", "/admin/results/11111111-1111-4111-8111-111111111111", "/analyst", "/analyst/audit", "/me", "/practice", "/analyst/login"]) {
  test("unauthenticated " + path + " returns to the shared login", async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(page.getByRole("heading", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeVisible();
  });
}

for (const account of [
  { role: "user", prefix: "USER", home: "/me", label: "Người dùng", otherLabel: "Quản trị viên", menu: ["/me", "/report", "/precheck", "/lookup", "/alerts"], denied: ["/admin", "/admin/drills", "/admin/results", "/admin/audit", "/analyst", "/security-report"], deniedApis: ["/api/admin/drills", "/api/admin/security-drills", "/api/admin/drills/audit", "/api/admin/drills/11111111-1111-4111-8111-111111111111", "/api/analyst/helpdesk", "/api/cases", "/api/health/details"] },
  { role: "analyst", prefix: "ANALYST", home: "/analyst", label: "Nhân viên", otherLabel: "Người dùng", menu: ["/analyst", "/analyst/intel", "/analyst/security", "/analyst/helpdesk", "/analyst/audit"], denied: ["/admin", "/admin/drills", "/admin/results", "/admin/audit", "/me"], deniedApis: ["/api/admin/drills", "/api/admin/security-drills", "/api/me"] },
  { role: "admin", prefix: "ADMIN", home: "/admin", label: "Quản trị viên", otherLabel: "Nhân viên", menu: ["/admin"], denied: ["/analyst", "/me"], deniedApis: ["/api/analyst/helpdesk", "/api/cases", "/api/health/details", "/api/me"] },
] as const) {
  test("@db unified login and isolated " + account.role + " permissions", async ({ page }, testInfo) => {
    test.setTimeout(120000);
    const email = process.env[account.prefix + "_DEMO_EMAIL"];
    const password = process.env[account.prefix + "_DEMO_PASSWORD"];
    test.skip(!email || !password, "Requires configured demo credentials.");
    await page.goto("/login");
    // Deliberately select the wrong workspace: authentication must use actual account role.
    await test.step("Chọn không gian khác vai trò tài khoản", () => selectWorkspace(page, account.otherLabel));
    await page.getByLabel("Email", { exact: true }).fill(email!);
    await page.getByLabel("Mật khẩu", { exact: true }).fill(password!);
    await test.step("Đăng nhập thật và kiểm tra vai trò máy chủ", async () => {
      const login = page.waitForResponse(response => response.url().endsWith("/api/auth/login") && response.request().method() === "POST", { timeout: 30000 });
      await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
      expect((await login).status()).toBe(200);
      await expect(page).toHaveURL(new RegExp(account.home + "$"));
    });
    const menu = page.getByRole("navigation", { name: "Điều hướng không gian", exact: true });
    await expect(menu).toBeVisible();
    await expect(page.getByText(account.label, { exact: true }).first()).toBeVisible();
    expect(await menu.getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("href")))).toEqual(account.menu);
    await page.screenshot({path: testInfo.outputPath("mori-" + account.role + ".png"), fullPage:true});
    const cookies = await page.context().cookies();
    expect(cookies.find(cookie => cookie.name === "scamdesk_session")?.httpOnly).toBe(true);
    await page.goto("/");
    await expect(page).toHaveURL(new RegExp(account.home + "$"));
    for (const path of account.denied) await test.step("Chặn truy cập trang " + path, async () => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(account.home + "$"));
    });
    if (account.role === "admin") {
      await page.goto("/security-report");
      await expect(page).toHaveURL(/\/login(?:\?|$)/);
    }
    for (const path of account.deniedApis) await test.step("Chặn API " + path, async () => {
      expect((await page.request.get(path, { timeout: 15000 })).status()).toBe(401);
    });
  });
}

test("Login has three Vietnamese choices, password visibility and reduced motion", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({width,height:900});
    await page.goto("/login");
    await expect(page.getByRole("heading",{name:"Đăng nhập",exact:true})).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(/\b(?:analyst|admin|staff)\b/i);
    await expect(page.locator("body")).not.toContainText(/MoMo Hackathon/i);
    await expect(page.locator(".mori-login-intro > .mori-night-scene")).toBeVisible();
    expect(await page.locator(".mori-login-intro").evaluate(el => getComputedStyle(el, "::after").content)).toBe("none");
    expect(await page.locator(".mori-login-copy > p").first().evaluate(el => getComputedStyle(el, "::before").pointerEvents)).toBe("none");
    expect(await page.locator(".mori-login-copy").evaluate(el => Number(getComputedStyle(el).zIndex))).toBeGreaterThan(1);
    await expect(page.getByRole("navigation", {name:"Đường dẫn trang"}).getByRole("link",{name:"Về trang chủ"})).toHaveAttribute("href","/");
    await expect(page.getByRole("navigation", {name:"Điều hướng không gian",exact:true})).toHaveCount(0);
    for (const label of ["Quản trị viên","Nhân viên","Người dùng"]) {
      await test.step(`Chọn ${label} tại ${width}px`, () => selectWorkspace(page, label));
    }
    await page.getByLabel("Mật khẩu",{exact:true}).fill("sample-only");
    await page.getByRole("button",{name:"Hiện nội dung mật khẩu"}).click();
    await expect(page.getByLabel("Mật khẩu",{exact:true})).toHaveAttribute("type","text");
    await page.getByRole("button",{name:"Ẩn nội dung mật khẩu"}).click();
    await expect(page.getByLabel("Mật khẩu",{exact:true})).toHaveAttribute("type","password");
    await page.getByLabel("Mật khẩu",{exact:true}).clear();
    await expect(page.getByRole("link",{name:"Gửi báo cáo không cần đăng nhập"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
    expect(await page.locator(".mori-thread").evaluate(el=>parseFloat(getComputedStyle(el).animationDuration))).toBeLessThan(.01);
    await page.screenshot({path:testInfo.outputPath("mori-login-"+width+".png"),fullPage:true});
  }
});

test("Guest homepage is an animated story, not a workspace", async ({page},testInfo) => {
  for (const width of [375,768,1280]) {
    await page.setViewportSize({width,height:800});
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.goto("/");
    await expect(page.getByRole("heading",{name:"Hai cuộc gọi, cùng một lời dặn"})).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/MoMo Hackathon/i);
    await expect(page.locator(".mori-home-hero > .mori-night-scene")).toBeVisible();
    expect(await page.locator(".mori-home-hero").evaluate(el => getComputedStyle(el, "::after").content)).toBe("none");
    expect(await page.locator(".mori-hero-reveal h1").evaluate(el => getComputedStyle(el, "::before").pointerEvents)).toBe("none");
    await expect(page.locator(".mori-home-hero .mori-thread-glow")).toHaveCount(1);
    await expect(page.locator(".mori-home-hero .mori-lens-glint")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Đọc câu chuyện", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Câu chuyện", exact: true })).toHaveCount(0);
    const loginLink = page.getByRole("link", { name: "Đăng nhập", exact: true });
    await expect(loginLink).toHaveCount(1);
    await expect(loginLink).toBeVisible();
    await expect(loginLink).toHaveAttribute("href", "/login");
    const button = await loginLink.boundingBox();
    expect(button).not.toBeNull();
    expect(button!.x + button!.width).toBeLessThan(width * 0.7);
    await expect(page.locator("#cau-chuyen")).toContainText("Câu chuyện được diễn đạt lại từ hai hồ sơ giả lập");
    await page.locator(".mori-step").last().scrollIntoViewIfNeeded();
    await expect(loginLink).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
    const forbidden=["/report","/precheck","/lookup","/alerts","/admin","/analyst","/me","/practice","/security-report"];
    const links=await page.getByRole("link").evaluateAll(items=>items.map(item=>item.getAttribute("href")||""));
    expect(links.filter(href=>forbidden.some(path=>href===path||href.startsWith(path+"/")))).toEqual([]);
    await expect(page.getByRole("navigation",{name:"Điều hướng không gian",exact:true})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
    expect(await page.locator(".mori-hero-reveal h1").evaluate(el=>getComputedStyle(el).animationName)).toBe("mori-enter");
    await page.emulateMedia({reducedMotion:"reduce"});
    expect(await page.locator(".mori-hero-reveal h1").evaluate(el=>getComputedStyle(el).animationName)).toBe("none");
    await page.screenshot({path:testInfo.outputPath("mori-story-"+width+".png"),fullPage:true});
  }
});

test("Public subpages have a safe return route, even when opened directly", async ({ page }) => {
  await page.setViewportSize({width:375,height:800});
  for (const path of ["/login", "/report", "/lookup", "/precheck", "/alerts", "/security-report"]) {
    await page.goto(path);
    const back = page.getByRole("navigation",{name:"Đường dẫn trang"}).getByRole("link",{name:"Về trang chủ",exact:true});
    await expect(back).toBeVisible();
    await expect(back).toHaveAttribute("href","/");
    const current = page.getByRole("navigation", {name:"Đường dẫn trang"}).locator('[aria-current="page"]');
    await expect(current).toBeVisible();
    expect(await current.evaluate(el => getComputedStyle(el).fontSize)).toBe(await back.evaluate(el => getComputedStyle(el).fontSize));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
    await back.click();
    await expect(page).toHaveURL(/\/$/);
  }
  await page.goto("/report/DEMO-mobile");
  await expect(page.getByRole("navigation",{name:"Đường dẫn trang"}).getByRole("link",{name:"Về gửi báo cáo",exact:true})).toHaveAttribute("href","/report");
});

test("Story chapters and bullets are monochrome outside the reading band, colored on scroll or hover", async ({page}) => {
  for (const width of [375,768,1280]) {
    await page.setViewportSize({width,height:740});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/");
    const chapters=page.locator(".mori-story-journey .mori-step");
    const first=chapters.first();
    const last=chapters.last();
    await expect(chapters).toHaveCount(4);
    await expect(last).toHaveAttribute("data-story-color","pending");
    await expect(last).toHaveCSS("filter","grayscale(1)");
    await expect(last.locator(".mori-art")).toHaveCSS("filter","none");
    // Make the first bullet visible near the bottom but outside the reading band.
    await first.evaluate(el=>window.scrollTo(0,window.scrollY+el.getBoundingClientRect().top-window.innerHeight*.73));
    await expect(first).toHaveAttribute("data-story-color","pending");
    await expect(first).toHaveCSS("filter","grayscale(1)");
    if (width === 1280) {
      await first.hover({position:{x:60,y:20}});
      await expect(first).toHaveCSS("filter","grayscale(0)");
      await page.mouse.move(0,0);
      await expect(first).toHaveCSS("filter","grayscale(1)");
    }
    // Bring the first bullet into the central reading band.
    await first.evaluate(el=>window.scrollTo(0,window.scrollY+el.getBoundingClientRect().top-window.innerHeight*.38));
    await expect(first).toHaveAttribute("data-story-color","active");
    await expect(first).toHaveCSS("filter","grayscale(0)");
    await expect(last).toHaveAttribute("data-story-color","pending");
    await last.evaluate(el=>window.scrollTo(0,window.scrollY+el.getBoundingClientRect().top-window.innerHeight*.38));
    await expect(last).toHaveAttribute("data-story-color","active");
    await expect(last).toHaveCSS("filter","grayscale(0)");
    await expect(first).toHaveAttribute("data-story-color","pending");
    await expect(first).toHaveCSS("filter","grayscale(1)");
    await page.evaluate(()=>window.scrollTo(0,0));
    await expect(last).toHaveAttribute("data-story-color","pending");
    await expect(last).toHaveCSS("filter","grayscale(1)");
  }
});
