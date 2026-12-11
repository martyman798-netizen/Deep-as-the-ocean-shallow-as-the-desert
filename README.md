# Deep as the ocean, shallow as the desert

A quiet place to share inner ideas.

The home page is a world you travel through. It opens at night on the dunes, looking out over the beach to the sea under a low moon. From there you can go two ways. Scroll up and you rise into the sky, where your thoughts are stars you can reach for. Scroll down and you walk to the shore and sink into the sea, where the truth might hurt and still feel good, all the way to a treasure at the bottom. It is drawn like a print on paper: a few flat inks, light in hard bands, and a fine grain over everything. The reading pages stay calm and plain.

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
   place: sky
   ---

   Your first paragraph. Its first letter becomes a large initial.

   Leave an empty line between paragraphs.

   > A line starting with ">" becomes a large, quiet quotation.

   ---

   Three dashes on their own line make a pause: · · ·
   ```

4. Choose **Commit changes**. The site updates by itself in a minute or two.

`place` says where the thought lives in the world (you can leave it out):

| `place:` | Where it appears |
| --- | --- |
| `sky` | a star up in the night sky, for the light, simple thoughts (`desert` means the same) |
| `shore` | a cairn of stones on the beach, where the two meet (used if you leave `place` out) |
| `ocean` | a light drifting in the deep, for the truths that might hurt and still feel good |
| `core` | the very bottom of the sea, in place of the treasure (see below) |

Thoughts with `place: sky` are spread up through the sky, oldest lowest. Thoughts with `place: ocean` are spread along the whole way down, past the twilight, the midnight and the abyss, and down a trench to about 11,000 metres, oldest highest.

At the bottom lies the treasure, with a thread of light rising from it to every thought in the sea. On the way down it is dark and says *Not yet known*. When you reach it, it opens and asks: *Perhaps our last invention?* Those words are under `core:` in `_config.yml`. If you would rather put one of your thoughts there, give it `place: core`; it is then lit from the start and opens like the others. Only one thought can hold that place; if more than one says `core`, the first is used and the rest join the ocean.

In the world, the oldest thought is met first. In the list at `/thoughts/`, thoughts appear newest first. Each one gets a Roman numeral in the order it was written. To edit or remove a thought, edit or delete its file.

### Small things you can do in a post

| You write | You get |
| --- | --- |
| `*a few words*` | *italics* |
| `**a few words**` | **bold** |
| `[words](https://example.com)` | a link |
| `## A heading` | a section heading |
| `![description](/assets/images/photo.jpg)` | an image (upload it to `assets/images` first) |

---

## Publishing it to the world (one-time setup)

The site is hosted for free on **Cloudflare Pages**. Once it's connected, every change you commit to GitHub goes live by itself in a minute or two. The repository can stay private.

1. Sign in to [Cloudflare](https://dash.cloudflare.com/) (a free account is enough).
2. Go to **Workers & Pages → Create → Pages → Import an existing Git repository**. Connect your GitHub account when asked, and pick this repository.
3. Fill in the build settings:

   | Setting | Value |
   | --- | --- |
   | Production branch | the branch that holds this site, e.g. `main` |
   | Framework preset | `None` |
   | Build command | `bundle exec jekyll build` |
   | Build output directory | `_site` |

   You don't need any environment variables. Cloudflare reads the Ruby version from `.ruby-version` and installs everything in the `Gemfile` by itself.
4. Choose **Save and Deploy**. After a minute or two, the site is live at an address like:

   **https://deep-as-the-ocean-shallow-as-the-desert.pages.dev**

5. If Cloudflare gives you a different address, put it in `url` in `_config.yml`, so links in the RSS feed and on search engines point to the right place.

Every other branch you push gets its own private preview address. You can try a change there before it reaches the real site.

### Using your own domain

In your Cloudflare Pages project, open **Custom domains → Set up a custom domain** and follow the steps. Then set `url` in `_config.yml` to your domain, for example `url: "https://deepandshallow.com"`.

---

## The world on the home page

- **Getting around.** The page opens in the middle, on the dunes. Scroll, swipe or use the arrow keys, Page Up and Page Down to go up into the sky or down into the sea. The rail on the right shows where you are, from the top of the sky to the bottom of the sea. Click *Stars*, *Shore*, *Deep*, *Abyss* or *Bottom*, or one of the dots, to travel there. Click a star, a landmark or its label to read the thought.
- **Keyboard and screen readers.** Every label is a real link. Pressing Tab moves from thought to thought, and the world travels to each one.
- **Coming back.** *Back into the world* at the end of a thought returns you to that thought's landmark. The browser's back button returns you to where you were.
- **The words along the way.** The names and lines for the sky, the shore and each layer of the sea, the words of the treasure at the bottom, and the closing words are all under `world:` in `_config.yml`.
- **When it can't run.** If a browser has no WebGL or JavaScript, the home page shows the plain title and list of thoughts instead. For readers who ask their device for reduced motion, the world moves straight to where they scroll, with no easing.

The world is built with [three.js](https://threejs.org/) (MIT licence), kept in `assets/js/lib/` so the site needs nothing from other servers. The scene itself lives in `assets/js/world.js`.

---

## Making it yours

Open `_config.yml`:

- `title` is the large line on the home page. The part before the comma is upright, the part after is italic.
- `description` is the small line above it.
- `author` is your name, shown in the footer.
- `url` is the site's public address.

Colours and type live in `assets/css/style.css`. The two moods are defined at the top of that file.

---

## Previewing on your own computer (optional)

You need [Ruby](https://www.ruby-lang.org/), ideally the version in `.ruby-version`. Then, in this folder:

```sh
bundle install
bundle exec jekyll serve
```

Open http://localhost:4000. The page reloads as you save posts.

---

## What's in here

```
_posts/            your thoughts, one Markdown file each
_layouts/          page templates: the world (home), post, and the shared frame
_includes/         small helpers (Roman numerals, the list of thoughts)
assets/css/        the stylesheet
assets/js/world.js the 3D world on the home page
assets/js/lib/     three.js, the 3D library it uses
thoughts.html      the plain list of all thoughts, at /thoughts/
assets/favicon.svg the little sun-on-the-horizon icon
_config.yml        site settings
index.html         the home page
404.html           "Lost at sea" page
_headers           security headers Cloudflare adds to every page
_redirects         short addresses (/rss and /feed lead to the feed)
Gemfile            the tools Cloudflare installs to build the site
Gemfile.lock       their exact versions, so every build is the same
.ruby-version      the Ruby version Cloudflare builds with
```

Readers can follow along by RSS at `/feed.xml` (or `/rss`).
