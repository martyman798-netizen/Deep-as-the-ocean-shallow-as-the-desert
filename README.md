# Deep as the ocean, shallow as the desert

A quiet place to share inner ideas.

The site has two moods. **Desert** is warm and light. **Ocean** is deep and dark. It follows the reader's device setting, and readers can switch with the *Desert / Ocean* control in the corner.

---

## Writing a new thought

Each thought is one text file in the `_posts` folder. You can write one straight from the GitHub website:

1. Open the `_posts` folder on GitHub and choose **Add file → Create new file**.
2. Name it with the date and a few words, for example:

   ```
   2026-11-10-on-stillness.md
   ```

3. Start the file with a title between two lines of dashes, then write:

   ```markdown
   ---
   title: On stillness
   ---

   Your first paragraph. Its first letter becomes a large initial.

   Leave an empty line between paragraphs.

   > A line starting with ">" becomes a large, quiet quotation.

   ---

   Three dashes on their own line make a pause: · · ·
   ```

4. Choose **Commit changes**. The site updates by itself in a minute or two.

Thoughts appear newest first. Each one gets a Roman numeral in the order it was written. To edit or remove a thought, edit or delete its file.

### Small things you can do in a post

| You write | You get |
| --- | --- |
| `*a few words*` | *italics* |
| `**a few words**` | **bold** |
| `[words](https://example.com)` | a link |
| `## A heading` | a section heading |
| `![description]({{ site.baseurl }}/assets/images/photo.jpg)` | an image (upload it to `assets/images` first) |

---

## Publishing it to the world (one-time setup)

The site is hosted for free by **GitHub Pages**.

1. The repository must be **public**: **Settings → General → Danger Zone → Change visibility**. Private repositories can only use Pages on a paid plan.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*. Pick the branch that holds this site (for example `main`) and the `/ (root)` folder, then **Save**.
4. After a minute or two, the site is live at:

   **https://martyman798-netizen.github.io/Deep-as-the-ocean-shallow-as-the-desert/**

### Using your own domain

To use your own domain (such as `deepandshallow.com`), add it under **Settings → Pages → Custom domain**. Then, in `_config.yml`, set `url` to your domain and `baseurl` to `""`.

---

## Making it yours

Open `_config.yml`:

- `title` is the large line on the home page. The part before the comma is upright, the part after is italic.
- `description` is the small line above it.
- `author` is your name, shown in the footer.

Colours and type live in `assets/css/style.css`. The two moods are defined at the top of that file.

---

## Previewing on your own computer (optional)

You need [Ruby](https://www.ruby-lang.org/). Then, in this folder:

```sh
gem install jekyll jekyll-feed jekyll-seo-tag
jekyll serve --baseurl ""
```

Open http://localhost:4000. The page reloads as you save posts.

---

## What's in here

```
_posts/            your thoughts, one Markdown file each
_layouts/          page templates: home, post, and the shared frame
_includes/         small helpers (Roman numerals)
assets/css/        the stylesheet
assets/favicon.svg the little sun-on-the-horizon icon
_config.yml        site settings
index.html         the home page
404.html           "Lost at sea" page
```

Readers can follow along by RSS at `/feed.xml`.
