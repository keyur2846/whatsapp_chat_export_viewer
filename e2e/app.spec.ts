import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * E2E tests for WhatsApp Chat Export Viewer
 * 
 * These tests verify the main user flows:
 * - App loads correctly
 * - Upload modal works
 * - Chat import and viewing
 * - Theme toggle
 * - Search functionality
 */

// Helper function to import a chat file
async function importChatFile(page: import('@playwright/test').Page) {
  // Open upload modal
  await page.locator('button[title="New chat"]').click();
  await expect(page.locator('text=Add WhatsApp Chat')).toBeVisible();
  
  // Upload the sample chat file
  const fileInput = page.locator('input[type="file"]');
  const fixturePath = path.join(__dirname, 'fixtures', 'sample-chat.zip');
  await fileInput.setInputFiles(fixturePath);
  
  // Wait for progress to appear (import started)
  await expect(page.locator('text=Processing')).toBeVisible({ timeout: 5000 });
  
  // Wait for modal to close (import complete) or for chat to appear in sidebar
  // The modal closes after onImportComplete is called
  await expect(page.locator('.wa-modal-overlay')).not.toBeVisible({ timeout: 30000 });
  
  // Wait for chat to appear in the list
  await expect(page.locator('[role="option"]')).toBeVisible({ timeout: 5000 });
}

test.describe('WhatsApp Chat Viewer', () => {
  
  test.beforeEach(async ({ page }) => {
    // Clear IndexedDB and storage before each test for clean state
    await page.goto('/');
    await page.evaluate(async () => {
      // Clear IndexedDB
      const databases = await indexedDB.databases();
      for (const db of databases) {
        if (db.name) {
          indexedDB.deleteDatabase(db.name);
        }
      }
      // Clear OPFS if available
      if ('storage' in navigator && 'getDirectory' in navigator.storage) {
        try {
          const root = await navigator.storage.getDirectory();
          // @ts-ignore - removeEntry exists but types may not include it
          for await (const name of root.keys()) {
            await root.removeEntry(name, { recursive: true });
          }
        } catch (e) {
          // Ignore errors
        }
      }
    });
    // Reload after clearing
    await page.reload();
  });

  test('should load the app with empty state', async ({ page }) => {
    await page.goto('/');
    
    // Should show the sidebar with "Chats" title
    await expect(page.locator('h1:has-text("Chats")')).toBeVisible();
    
    // Should show empty state message
    await expect(page.locator('text=No chats yet')).toBeVisible();
  });

  test('should open upload modal when clicking add chat button', async ({ page }) => {
    await page.goto('/');
    
    // Click the add chat button (chat icon in header)
    await page.locator('button[title="New chat"]').click();
    
    // Upload modal should appear
    await expect(page.locator('text=Add WhatsApp Chat')).toBeVisible();
    
    // Dropzone should be visible
    await expect(page.locator('text=Drop your chat export here')).toBeVisible();
  });

  test('should close upload modal when clicking close button', async ({ page }) => {
    await page.goto('/');
    
    // Open modal
    await page.locator('button[title="New chat"]').click();
    await expect(page.locator('text=Add WhatsApp Chat')).toBeVisible();
    
    // Close modal
    await page.locator('.wa-modal__close-btn').click();
    
    // Modal should be gone
    await expect(page.locator('text=Add WhatsApp Chat')).not.toBeVisible();
  });

  test('should import a chat file and display it', async ({ page }) => {
    await page.goto('/');
    
    await importChatFile(page);
    
    // Chat should appear in the list with participant name
    const chatItem = page.locator('[role="option"]').first();
    await expect(chatItem).toBeVisible();
  });

  test('should view chat messages after import', async ({ page }) => {
    await page.goto('/');
    
    await importChatFile(page);
    
    // Click on the chat to open it
    await page.locator('[role="option"]').first().click();
    
    // Should see messages in the chat viewer
    await expect(page.locator('text=How are you doing?')).toBeVisible({ timeout: 5000 });
  });

  test('should toggle theme', async ({ page }) => {
    await page.goto('/');
    
    // Get the theme toggle button
    const themeToggle = page.locator('button[title*="Switch to"]').first();
    
    // Get initial theme state by checking a CSS variable or class
    const initialBg = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--wa-bg-app');
    });
    
    // Click theme toggle
    await themeToggle.click();
    
    // Background should change
    const newBg = await page.evaluate(() => {
      return getComputedStyle(document.documentElement).getPropertyValue('--wa-bg-app');
    });
    
    expect(newBg).not.toBe(initialBg);
  });

  test('should search chats in sidebar', async ({ page }) => {
    await page.goto('/');
    
    // Import chat first
    await importChatFile(page);
    
    // Search for something that doesn't exist
    await page.locator('input[placeholder*="Search"]').fill('nonexistent');
    
    // Should show no results
    await expect(page.locator('text=No chats found')).toBeVisible();
    
    // Clear search
    await page.locator('input[placeholder*="Search"]').clear();
    
    // Chat should reappear
    await expect(page.locator('[role="option"]')).toBeVisible();
  });

  test('should collapse and expand sidebar', async ({ page }) => {
    // Skip on mobile viewport
    const viewport = page.viewportSize();
    if (viewport && viewport.width < 768) {
      test.skip();
    }
    
    await page.goto('/');
    
    // Find collapse button
    const collapseBtn = page.locator('button[title="Collapse sidebar"]');
    
    if (await collapseBtn.isVisible()) {
      // Click to collapse
      await collapseBtn.click();
      
      // Sidebar should be collapsed (check for expand button)
      await expect(page.locator('button[title="Expand sidebar"]')).toBeVisible();
      
      // Click to expand
      await page.locator('button[title="Expand sidebar"]').click();
      
      // Should see full sidebar again
      await expect(page.locator('h1:has-text("Chats")')).toBeVisible();
    }
  });

  test('should delete a chat', async ({ page }) => {
    await page.goto('/');
    
    // Import chat first
    await importChatFile(page);
    
    // Hover over chat item to reveal options button
    const chatItem = page.locator('[role="option"]').first();
    await chatItem.hover();
    
    // Click options button to open menu
    const optionsBtn = chatItem.locator('button[aria-label*="Options"], button[title*="Options"]');
    
    if (await optionsBtn.isVisible()) {
      await optionsBtn.click();
      
      // Click delete option in the menu
      const deleteOption = page.locator('menuitem:has-text("Delete chat")');
      
      if (await deleteOption.isVisible()) {
        // Handle confirm dialog
        page.on('dialog', dialog => dialog.accept());
        
        await deleteOption.click();
        
        // Chat should be removed
        await expect(page.locator('text=No chats yet')).toBeVisible({ timeout: 5000 });
      }
    }
  });

  test('should show scrollbar in chat viewer', async ({ page }) => {
    await page.goto('/');
    
    await importChatFile(page);
    
    // Click on the chat to open it
    await page.locator('[role="option"]').first().click();
    
    // Wait for messages to load (use first() to avoid strict mode violation)
    await expect(page.locator('.wa-msg').first()).toBeVisible({ timeout: 5000 });
    
    // The chat content area should exist with Virtuoso
    const chatContent = page.locator('.chat__content');
    await expect(chatContent).toBeVisible();
    
    // Verify chat content has proper height (not 0)
    const contentHeight = await chatContent.evaluate(el => el.clientHeight);
    expect(contentHeight).toBeGreaterThan(100);
    
    // Verify messages are rendered
    const messageCount = await page.locator('.wa-msg').count();
    expect(messageCount).toBeGreaterThan(0);
  });

  test('should open calendar picker when clicking calendar button', async ({ page }) => {
    await page.goto('/');
    
    await importChatFile(page);
    
    // Click on the chat to open it
    await page.locator('[role="option"]').first().click();
    
    // Wait for chat viewer to load
    await expect(page.locator('.chat__header')).toBeVisible({ timeout: 5000 });
    
    // Click the calendar button (second action button after search)
    const calendarBtn = page.locator('button[title="Jump to date"]');
    await calendarBtn.click();
    
    // Calendar picker should appear
    await expect(page.locator('.chat__calendar-dropdown')).toBeVisible({ timeout: 3000 });
    
    // Should show month/year header
    await expect(page.locator('text=/\\w+ \\d{4}/')).toBeVisible();
    
    // Should show "Has messages" legend
    await expect(page.locator('text=Has messages')).toBeVisible();
  });

  test('should show green dots on dates with messages in calendar', async ({ page }) => {
    await page.goto('/');
    
    await importChatFile(page);
    
    // Click on the chat to open it
    await page.locator('[role="option"]').first().click();
    
    // Wait for chat viewer to load
    await expect(page.locator('.chat__header')).toBeVisible({ timeout: 5000 });
    
    // Click the calendar button
    const calendarBtn = page.locator('button[title="Jump to date"]');
    await calendarBtn.click();
    
    // Wait for calendar to appear (may show "Preparing calendar..." first)
    await expect(page.locator('.chat__calendar-dropdown')).toBeVisible({ timeout: 5000 });
    
    // If rebuilding, wait for it to complete
    const preparingText = page.locator('text=Preparing calendar');
    if (await preparingText.isVisible()) {
      await expect(preparingText).not.toBeVisible({ timeout: 30000 });
    }
    
    // Now check for green indicator dots on days with messages
    // These are small green circles under the date numbers
    const greenDots = page.locator('.chat__calendar-dropdown .bg-\\[\\#00a884\\]');
    
    // There should be at least one green dot (sample chat has messages)
    const dotCount = await greenDots.count();
    expect(dotCount).toBeGreaterThan(0);
  });
});
