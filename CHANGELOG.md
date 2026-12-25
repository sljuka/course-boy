# [0.3.0](https://github.com/znamo-app/znamo/compare/v0.2.0...v0.3.0) (2026-12-25)


### Bug Fixes

* **app:** the window and the page use the app's own icon, in place of Vite's ([cd28867](https://github.com/znamo-app/znamo/commit/cd2886701ec202cdc88b2e7468e235e01679607d))
* **course:** a file copied from another course's assets doesn't get its hash twice ([5b6c367](https://github.com/znamo-app/znamo/commit/5b6c367e428de884742425259402f27cd9877eac))
* **editor:** a new item's suggested name is in the course's language ([7207b4a](https://github.com/znamo-app/znamo/commit/7207b4a1b0e545923d4dc020a9ebea3570ad3cba))
* **editor:** more room in and around a timeline point's or exercise's frame ([de8db5c](https://github.com/znamo-app/znamo/commit/de8db5c3277e32123d0398481629932090d78015))
* **editor:** the explorer also marks removed and reordered items (SLJ-157) ([46158de](https://github.com/znamo-app/znamo/commit/46158debb8e881d868cf7e83869e046c8c95e93c))
* **exercises:** new written calculations print without extra space (SLJ-231) ([e8ec3b7](https://github.com/znamo-app/znamo/commit/e8ec3b7453dadb1c46277c4712b9779933176b75))
* **i18n:** counts of 2–4 in Serbian are written in Serbian, not English ([389d63a](https://github.com/znamo-app/znamo/commit/389d63a16af77bcae46ee6decff61d871ba75872))
* **i18n:** translate the exercise examples and the lesson menu's Course group ([f62d66c](https://github.com/znamo-app/znamo/commit/f62d66c9083daaa1c3ed53569ee46603d31761d1))
* **i18n:** translate the number exercise editor (SLJ-234) ([a3fade9](https://github.com/znamo-app/znamo/commit/a3fade97717436158c29c1c14e236cb6c789d332))
* **i18n:** translate the test and course editors and every exercise kind (SLJ-235) ([96104e0](https://github.com/znamo-app/znamo/commit/96104e0dd6a40e71ad4f889d225943e0e31170cc))
* **lesson:** more room below headings ([21010e1](https://github.com/znamo-app/znamo/commit/21010e1b8bc1e69fb2aa8860cc0668800e447747))
* **lessons:** a cluster's events read from the earliest at the top to the latest at the bottom ([94df59f](https://github.com/znamo-app/znamo/commit/94df59f58ca7ac84b653df6b68e3f438f7808abf))
* **lessons:** a full-width picture starts below a picture beside the text ([f2926bb](https://github.com/znamo-app/znamo/commit/f2926bb46a57ff3505f2927152b9e69cf368fed6))
* **lessons:** a picture beside the text is full width when the lesson column is narrow ([1dbb4a2](https://github.com/znamo-app/znamo/commit/1dbb4a22d7787107e874e9cb2d1b4ff52fa61688))
* **lessons:** a timeline cluster reserves about the room its lines need ([500a953](https://github.com/znamo-app/znamo/commit/500a953ab38e798767ad363c719d11861c093696))
* **lessons:** a timeline event's year and name stay centred under it ([2ec3cc4](https://github.com/znamo-app/znamo/commit/2ec3cc498c4e4263b7e66f4bb1264bcb6bfeb456))
* **lessons:** each course font file loads under a name of its own ([b5f61f3](https://github.com/znamo-app/znamo/commit/b5f61f3fcf5009a5ef0a70d634f7acf86a2a242e))
* **lessons:** passed timeline events' names in a darker grey ([a860bc7](https://github.com/znamo-app/znamo/commit/a860bc7cf77927376e7c6211b95baa6c5da0ba83))
* **lessons:** the current timeline event's name in the text color, not the accent ([ebff594](https://github.com/znamo-app/znamo/commit/ebff5941451acc41f62f6657f5d5787133390b17))
* **lessons:** the timeline icon for a ruler below a king is called Ruler ([118f4c9](https://github.com/znamo-app/znamo/commit/118f4c9840c684d277b04f444168c77f5abb1db2))
* **lessons:** the timeline rests on an event while its part of the lesson is in the middle ([11b7282](https://github.com/znamo-app/znamo/commit/11b7282dc3e0e91ea0138e8dc7d17390339bad11))
* **mcp:** writing a test's questions in one language keeps the other languages' text ([6f8797d](https://github.com/znamo-app/znamo/commit/6f8797d1f3c340b401f65a2603bd5b6f29d2d4b3))
* **mobile:** the lesson's previous and next buttons are the same width ([957770f](https://github.com/znamo-app/znamo/commit/957770ff86b9c57ad73c6e75943bb785cafea64a))
* **print:** a printed test is named after it and its code, not "Vite + React + TS" ([f1075b9](https://github.com/znamo-app/znamo/commit/f1075b91f2326d8d14d3562f20f1ca426d528401))
* **programs:** the list of your programs shows whether each is published ([fa24baf](https://github.com/znamo-app/znamo/commit/fa24baf1c6ef47dfcb4c39e20db431f09469e96a))
* **seeder:** report only what's kept in full; keep a program's courses through an update (SLJ-194) ([39770dd](https://github.com/znamo-app/znamo/commit/39770dd9e40a35cdee4dd9e2c3ca277f835beac7))
* **seeder:** the Umbrel app runs on the host's network, with Umbrel's per-install password (SLJ-194) ([eeffae8](https://github.com/znamo-app/znamo/commit/eeffae85c1758d9de558c0321632f8f6a99480ab))
* **serbian:** a picture's caption is transliterated whole, also with parentheses in it ([b9af64a](https://github.com/znamo-app/znamo/commit/b9af64a435748e21f0c330d41a0381e40373bf15))
* **serbian:** licence codes in picture credits stay as written ([d2ae4fa](https://github.com/znamo-app/znamo/commit/d2ae4fa503e947c2b7f746fd3da3355bad06c9f1))
* **sharing:** one request at a time per seeder, so none shares a number (SLJ-188) ([8340317](https://github.com/znamo-app/znamo/commit/8340317d0a08f88be31226daa10da768e6445f57))
* **sharing:** seeders pair again, resend what went unanswered, and keep a code once (SLJ-188) ([3bb4242](https://github.com/znamo-app/znamo/commit/3bb42424b002cb17d5500da2c492745e21d581f2))
* **sharing:** the teacher's app looks up what it publishes, so seeders get new versions (SLJ-194) ([e2d47bb](https://github.com/znamo-app/znamo/commit/e2d47bb1111f8369eed477b6f869a3bbcb734a63))


### Features

* **agents:** a setup tab per agent app, and a welcome when an agent connects ([619cb4a](https://github.com/znamo-app/znamo/commit/619cb4a62ab96adb496e1dd944d1cbd8b9966a4d))
* **agents:** writing a Serbian course's generated script is refused, saying what to write (SLJ-255) ([bcd13d5](https://github.com/znamo-app/znamo/commit/bcd13d56c6eff479456fe92f666592bf90e10b4c))
* **courses:** a course's timeline, every lesson's dated events and periods on one bar ([fadc216](https://github.com/znamo-app/znamo/commit/fadc21602cd47fe1df56894f812141c72d5be379))
* **editor:** the course editor's buttons sit in the breadcrumb row instead of a row of their own ([16a5ef9](https://github.com/znamo-app/znamo/commit/16a5ef9a18d742c6ca4ae88f0465dfb6805c0691))
* **editor:** the explorer marks what changed since the last version (SLJ-157) ([13a831f](https://github.com/znamo-app/znamo/commit/13a831f96b52fed2ae9c3f7ddce46da8e30d1257))
* **lessons:** a "…" menu on the timeline, with Larger text for the whole lesson (SLJ-251) ([0da934f](https://github.com/znamo-app/znamo/commit/0da934ffa2e999cee9f4901a486598507e9a9d10))
* **lessons:** a course's own font and a large first letter, set in its lesson style ([30c53ad](https://github.com/znamo-app/znamo/commit/30c53ad2e834ad580f4f6f736e08663aed3d5ce1))
* **lessons:** a lesson's timeline can show its events as steps in order, without a time scale ([97d7900](https://github.com/znamo-app/znamo/commit/97d7900bd150881df33b09971b6533e95adbf378))
* **lessons:** a period is a gradient with its name written large on it, events showing through ([7c3d8d9](https://github.com/znamo-app/znamo/commit/7c3d8d9a4fbb5680233db0a0dffc80a6730b5ec4))
* **lessons:** a period's name is large and centred on the part of its band in view ([c141536](https://github.com/znamo-app/znamo/commit/c14153668acab7b53efea0324f3868e9762f1c9e))
* **lessons:** a picture beside the text, left or right, with the text flowing around it (SLJ-257) ([0901f1a](https://github.com/znamo-app/znamo/commit/0901f1a22d132807dcfea88dbb4a2548c12e692a))
* **lessons:** a smaller timeline, and an event's icon as a badge on its picture (SLJ-250) ([d66ce84](https://github.com/znamo-app/znamo/commit/d66ce840274c8fd89b7cd443a5ba1ce610b360e2))
* **lessons:** a timeline event's type in the teacher's words, and icons for any subject ([ed50617](https://github.com/znamo-app/znamo/commit/ed50617beb2fe5f67b5e6fa2a5f21c261c410240))
* **lessons:** a timeline event's whole date, kind and name in a tooltip on hover ([9a2ebda](https://github.com/znamo-app/znamo/commit/9a2ebda91509d1619ed93a1349102b00e78a3746))
* **lessons:** a timeline settings block, with the bar's range of years and its periods (SLJ-252) ([7361716](https://github.com/znamo-app/znamo/commit/73617165ffb687edc3bd2e36ae458a8ea83cdca8))
* **lessons:** close timeline events as a small list, icon, year and name on one line (SLJ-256) ([8020870](https://github.com/znamo-app/znamo/commit/8020870507091c16acd24a9e6888fe075b0dfee0))
* **lessons:** every timeline event shows its year and name (SLJ-256) ([da31f16](https://github.com/znamo-app/znamo/commit/da31f168d1fa2c33302e33d1d7b7c6f472c44941))
* **lessons:** period names in a plain or a book lettering, chosen in the timeline settings ([7d8196e](https://github.com/znamo-app/znamo/commit/7d8196eee395115d7edfd6110be9ab0d581932dc))
* **lessons:** show or hide the timeline, and larger text for lessons and tests, from the player bar ([79ab05d](https://github.com/znamo-app/znamo/commit/79ab05da46832cf5bcaf206c68820b7918c630fe))
* **lessons:** the lesson's buttons sit in the breadcrumb row instead of a row of their own ([dda008e](https://github.com/znamo-app/znamo/commit/dda008eb59d34a706ecd749a2b693a8f65b896c4))
* **lessons:** the timeline bar spans the lesson page's whole width ([55455c7](https://github.com/znamo-app/znamo/commit/55455c7b5e44579977bec85abf09f4209876a552))
* **lessons:** the timeline shows an event's own date wording, and a short page starts mid-text ([0cee92f](https://github.com/znamo-app/znamo/commit/0cee92fb583e95c6dc2fbc7a34e0953e33256319))
* **lessons:** timeline event years in Serbian end with a dot ([b80c35c](https://github.com/znamo-app/znamo/commit/b80c35c1da0dfd968c22cf77f72d0710567457c3))
* **mcp:** agents can add languages to a course, and have Serbian Cyrillic made from Latin ([79ba86f](https://github.com/znamo-app/znamo/commit/79ba86f6ee03cbb2a4b475539e46bc7da1471108))
* **mcp:** agents set a course's lesson style: its own font and the large first letter ([2f7ad35](https://github.com/znamo-app/znamo/commit/2f7ad35d7403b394892db101a151dce6fc53fef8))
* **mobile:** a scanned code shows the course before importing it ([4223f28](https://github.com/znamo-app/znamo/commit/4223f28cbbfc908690fce4edda670692e90b335e))
* **mobile:** a test's SVG pictures show, drawn with react-native-svg ([a039cba](https://github.com/znamo-app/znamo/commit/a039cbaaebab33b37042bfbfbd892e411b6ad43c))
* **mobile:** design-system primitives with tokens from the desktop theme ([8c5de3d](https://github.com/znamo-app/znamo/commit/8c5de3dc575f781d62da33f44a110ebad9ca0678))
* **mobile:** import by scanning the teacher's QR code ([e0b6fc0](https://github.com/znamo-app/znamo/commit/e0b6fc0570d876e120d399e1035adf81df3f8d97))
* **mobile:** items that are pictures, pair colours and framed groups ([f192e4d](https://github.com/znamo-app/znamo/commit/f192e4df103f0975b0b480201e404d265775bee3))
* **mobile:** navigation with Expo Router, and the Learn, Import, course and lesson screens ([f21afeb](https://github.com/znamo-app/znamo/commit/f21afeb0e4d2101d1bd3fa6e20ec0ed7bdd0a75c))
* **mobile:** take a course's tests on the phone ([fa743d8](https://github.com/znamo-app/znamo/commit/fa743d8787a8c9e35dda33a58daa61838258f0e0))
* **mobile:** the found course shows its outline before importing ([50af80f](https://github.com/znamo-app/znamo/commit/50af80f4f1766c8a5d480898f47c107704259bf1))
* **mobile:** the phone uses the shared packages, and speaks Serbian ([77c0b63](https://github.com/znamo-app/znamo/commit/77c0b632d36faef0cf242cb45133be548eabdc07))
* **mobile:** word-types questions on the phone ([370377b](https://github.com/znamo-app/znamo/commit/370377b77528527d09410115d20c77a3ab6d91e5))
* new names for the identity file, lesson markers and the seeder ([6c4c0eb](https://github.com/znamo-app/znamo/commit/6c4c0ebc1979f1ee7b57c5e47121b38ff022c74a))
* **numeric:** a formula in the prompt's braces, e.g. {{a * 100}} (SLJ-233) ([793d99d](https://github.com/znamo-app/znamo/commit/793d99d5496635c4d30e2a901e584fab6861c7aa))
* **programs:** open a course from anywhere on its row or card ([1d1836b](https://github.com/znamo-app/znamo/commit/1d1836bd900d03a81734812779ad105a3d10fc56))
* **region-picker:** built-in maps drawn from Natural Earth ([61756ce](https://github.com/znamo-app/znamo/commit/61756cebf91ef358f6718ade17d4cdf73c26a22e))
* **seeder:** a channel or program keeps the courses it lists (SLJ-194) ([9ffd235](https://github.com/znamo-app/znamo/commit/9ffd2355d55fd1f747ba085e482a940518a9bc42))
* **seeder:** a web page to add, watch and remove what it keeps (SLJ-194) ([bab2a6f](https://github.com/znamo-app/znamo/commit/bab2a6f19727e2908a566be459ba1c36c8493ef0))
* **seeder:** accounts on the web page, the first one admin (SLJ-194) ([5cf64d8](https://github.com/znamo-app/znamo/commit/5cf64d8effd605ef3441706fe4f64558f3c121f3))
* **seeder:** answers teachers' apps, and pairing, removal and admin transfer by hand (SLJ-188) ([212edfa](https://github.com/znamo-app/znamo/commit/212edfaaa6a6b3b5c9aadd6a6554a4c996427a45))
* **seeder:** each card shows its version, and the one fetching (SLJ-194) ([acecc01](https://github.com/znamo-app/znamo/commit/acecc01082a60f250ef229d78e27ff3dd72a8edd))
* **seeder:** never fill the disk: new codes wait for space (SLJ-194) ([ec693db](https://github.com/znamo-app/znamo/commit/ec693db26fc401e9237b1c97b00d841aa1d955a9))
* **seeder:** paired teachers, who asked for each code, and their requests (SLJ-188) ([cd5f065](https://github.com/znamo-app/znamo/commit/cd5f065492a769a791052fae9867e2a4390cb1d6))
* **seeder:** the page shows what a code is before keeping it (SLJ-194) ([0b85a39](https://github.com/znamo-app/znamo/commit/0b85a39884253d20d4aa9a7047ccb485d3980ee6))
* **seeder:** the page's Teachers section, who added each code, and Make admin (SLJ-188) ([62bdd1b](https://github.com/znamo-app/znamo/commit/62bdd1b1e1d893cd6b0f872fa57a156963cbe680))
* **share:** a QR code of the course's or program's link in the Share dialog ([d1eae97](https://github.com/znamo-app/znamo/commit/d1eae9745a72bcd4c2cdcbebb7af15a637eb4bd0))
* **sharing:** a course's outline when its code is looked up (SLJ-187) ([d8beff0](https://github.com/znamo-app/znamo/commit/d8beff04489e3805fb16f12d0d838c8bbb8cf631))
* **sharing:** name what each seeder won't keep, and why, in My seeders (SLJ-188) ([ecd1ec2](https://github.com/znamo-app/znamo/commit/ecd1ec26cbbf75943a74f9ec2cedfb3cc75957ce))
* **sharing:** pairing codes and the channel between an app and its seeder (SLJ-188) ([32a5643](https://github.com/znamo-app/znamo/commit/32a5643f3dcb194e3cb93dd349ee5e2dc3279496))
* **sharing:** teachers add their seeders in Settings and see who keeps a course online (SLJ-188) ([f981b3a](https://github.com/znamo-app/znamo/commit/f981b3a2a47b08528a442b613290e1583a511232))
* **sharing:** the app pairs with its seeders and keeps what it publishes on them (SLJ-188) ([9abf099](https://github.com/znamo-app/znamo/commit/9abf0997839375f7314415e05f1e5f033813d82d))
* **sharing:** the messages between a teacher's app and their seeder (SLJ-188) ([ea18f83](https://github.com/znamo-app/znamo/commit/ea18f83c62824536d7011ba59afa6f4337d9edc6))
* **sharing:** the worker links an app and its seeders (SLJ-188) ([63dc06c](https://github.com/znamo-app/znamo/commit/63dc06c0e84d0fa16aca2d6b5fa4ad36dfd6e055))
* **test-player:** a test code rebuilds an attempt, from the dice menu and the sheet (SLJ-232) ([56dd610](https://github.com/znamo-app/znamo/commit/56dd6103e3f3a31696c6582fb66b6c53da1a5187))
* the app is called Znamo ([0c30dd6](https://github.com/znamo-app/znamo/commit/0c30dd67d3000eab0097362643fd22781f788e3f))
* **word-types:** every word can be clicked, and agents can make word-types questions ([518e34c](https://github.com/znamo-app/znamo/commit/518e34c391e90b6ae49c98dae439074bbde016df))

# [0.2.0](https://github.com/sljuka/course-boy/compare/v0.1.0...v0.2.0) (2026-11-17)


### Bug Fixes

* **editor:** keep leading spaces in code blocks (SLJ-231) ([05525ac](https://github.com/sljuka/course-boy/commit/05525ac4744876b18d547f96d59d8e14b262529c))
* **print:** several numeric answers get the chosen solution area ([85d03c0](https://github.com/sljuka/course-boy/commit/85d03c0a5a0f6b1c88cf84c7f7bbc452c81f907d))
* **sharing:** clear old versions' data on the teacher's computer too (SLJ-114) ([963daea](https://github.com/sljuka/course-boy/commit/963daea23d02831e3aa32c5cbff73a8efb53edbe)), closes [hypercore#891](https://github.com/hypercore/issues/891) [hypercore#896](https://github.com/hypercore/issues/896)


### Features

* **exercises:** written addition and subtraction in columns (SLJ-231) ([9230318](https://github.com/sljuka/course-boy/commit/923031837e3a4d4c04161e4069bf6451ce2b4b85))
* **security:** a content security policy for the app window (SLJ-154) ([a642ec2](https://github.com/sljuka/course-boy/commit/a642ec2fcabb46d89cb642881b2cf10e18c98ef1))
* **seeder:** a command line that keeps courses online without the app (SLJ-144) ([fb2f77d](https://github.com/sljuka/course-boy/commit/fb2f77d2fc2a6b49a67f94761198e55984ab7459))
* **sharing:** check an imported course for a newer version from its menu (SLJ-184) ([caf0f13](https://github.com/sljuka/course-boy/commit/caf0f13d1936f4a069d46eff4400607257286d17))
* **sharing:** keep a drive in full, for the headless seeder (SLJ-144) ([af4d7cb](https://github.com/sljuka/course-boy/commit/af4d7cb85d993da39d0e821417189a52e0c8fd47))

# [0.1.0](https://github.com/sljuka/course-boy/compare/v0.0.2...v0.1.0) (2026-11-10)


### Bug Fixes

* **exercises:** show long text on match and sort cards in full ([8b4f774](https://github.com/sljuka/course-boy/commit/8b4f774e883dbcfe3a2e115d4a8828cc6747db84))
* **put-in-order:** no numbers after a drag, highlight only the card in hand ([5f44013](https://github.com/sljuka/course-boy/commit/5f44013df98535551b4b45c11fd9e4b1e596c12f))


### Features

* **put-in-order:** drag cards into place (SLJ-180) ([868cc1f](https://github.com/sljuka/course-boy/commit/868cc1f6318b9bf1276e6f378f633e71bc937e4f))
