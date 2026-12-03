# Rich text: checks for a person

About fifteen minutes, in a real app, on a scratch card (Kanban) or a draft
assignment or answer (LMS). No knowledge of the code is needed. Do the steps
in order: they are ranked by how much a failure would hurt, so with five
minutes, do the first five.

Each step is one thing to do and what you should see. If you see anything
else, take a screenshot and mark the step failed.

Run it once on a phone (Android or iPhone) and once in a browser on a
computer, before each release that changes rich text.

## The steps

1. **Write and save.** Type two short paragraphs, with an empty line between
   them. Make one word bold and one word italic. Save, leave the screen and
   come back.
   *You see:* exactly what you typed, the same two paragraphs with the same
   gap, bold and italic where you put them.

2. **Add a link to words.** Select a word, tap the link button, type
   `https://example.org` as the address, and tap **Add link**.
   *You see:* the word underlined in the link colour. Tapping it after saving
   opens example.org in the browser.

3. **Edit a link from inside it.** Put the cursor in the middle of that link
   (do not select anything) and tap the link button.
   *You see:* the panel says **Edit link**, with the link's whole word and its
   address filled in. Change the address to `https://example.com`, tap **Save
   link**. Only that word links, now to example.com.

4. **Edit a link from part of it.** Select just the first two letters of the
   link and tap the link button.
   *You see:* **Edit link** with the whole word, not the two letters.
   Tap **Remove link**: the word stays, no longer a link, with no
   question asked.

5. **Typing next to a link.** Make a new link, put the cursor right after
   its last letter and type a few letters. Then do the same right before its
   first letter.
   *You see:* the new letters are plain text, not part of the link, at both
   ends.

6. **A list.** Make a bulleted list of three items, then a numbered list of
   three. Save and come back.
   *You see:* the same lists, numbered 1, 2, 3, with nothing added or
   merged. On a computer, Shift+Enter inside a list item starts a new
   item.

7. **Arabic.** Type a line of Arabic, then a line of English under it.
   Save and come back.
   *You see:* the Arabic line starts on the right, the English on the left.
   Then put an Arabic word inside a bulleted list: the bullet stays beside it.

8. **Paste.** Copy a paragraph with a heading, bold text, a link and a
   table from Google Docs or Word, and paste it into the box.
   *You see:* the words, bold and the link kept; the heading and table become
   plain text. Nothing is lost and nothing strange appears (no `<`, `*` or
   `#` characters).

9. **Copy out.** On a saved description, comment or answer, press and hold
   (phone) or drag (computer) to select across two paragraphs and copy.
   *You see:* both paragraphs selected at once, and pasting them elsewhere
   gives the words.

10. **Keyboard and toolbar on a small phone.** On the smallest phone you
    have, start typing at the bottom of a long text.
    *You see:* the line you are typing stays above the keyboard, and the
    toolbar stays reachable.

11. **Autocorrect and swipe typing next to a link.** With autocorrect on,
    swipe-type a word right after a link, and let autocorrect change a word
    inside the link's words.
    *You see:* the swiped word is plain; the link keeps its address.

12. **Dictation.** Dictate a sentence into the box.
    *You see:* the sentence, once, where the cursor was.

13. **Screen reader.** Turn on TalkBack (Android) or VoiceOver (iPhone) and
    move through the toolbar, then onto a saved link.
    *You see / hear:* each button read by its name (Bold, Italic, Bullet
    list, Numbered list, Link), and the link read as a link.

14. **Mentions (Kanban only).** In a comment, type `@` and the first letters
    of a colleague's name, pick them, and post.
    *You see:* their name as a mention in the posted comment, and they get a
    notification.

## Report

Copy this and fill it in:

```
Device and system version:
App and version (from More):
Surface: phone / browser (which)
Steps passed:
Steps failed (number, what you saw, screenshot):
```

Each failure becomes an automated check where one can be written.
