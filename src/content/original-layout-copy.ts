import { applyRelaunch, relaunchFields } from './relaunch.js';
import type { SiteDocument } from './site-content.js';

const fields: Record<string, Record<string, string>> = {};
const put = (page: string, key: string, de: string, en: string) => {
  fields[page] ||= {};
  fields[page][key + '_de'] = de;
  fields[page][key + '_en'] = en;
};
const alias = (page: string, target: string, source: string) => put(page, target, relaunchFields[page][source + '_de'], relaunchFields[page][source + '_en']);
alias('weddings', 'photo_text', 'intro');
alias('weddings', 'styles_intro', 'style_text');
put('weddings', 'photo_heading', 'Euer Tag. Echt festgehalten.', 'Your day. Honestly captured.');
put('weddings', 'video_text', relaunchFields.weddings.video_text_de + ' ' + relaunchFields.weddings.video_note_de, relaunchFields.weddings.video_text_en + ' ' + relaunchFields.weddings.video_note_en);
put('weddings', 'styles_title', 'Meine Bildsprache', 'My photographic approach');
put('weddings', 'style1_title', 'Natürliche Farben', 'Natural colours');
put('weddings', 'style1_text', 'Natürliche Hauttöne und Farben, die zur Situation passen. Die Bearbeitung bleibt über eure ganze Reportage hinweg zusammenhängend.', 'Natural skin tones and colours that suit the moment. Editing stays consistent throughout your story.');
put('weddings', 'style2_title', 'Dokumentarischer Blick', 'A documentary eye');
put('weddings', 'style2_text', 'Ich halte fest, was entsteht: Begegnungen, kleine Gesten und die Stimmung dazwischen. Bei euren Paarbildern gebe ich euch Orientierung, wenn ihr sie braucht.', 'I capture encounters, small gestures and the atmosphere in between. For couple portraits, I offer direction when you need it.');
put('weddings', 'style3_title', 'Bewusste Gestaltung', 'Considered composition');
put('weddings', 'style3_text', 'Licht, Bildaufbau und Details geben den Bildern Charakter. Ein leichter Editorial-Einfluss ergänzt die natürlichen Momente, statt sie zu ersetzen.', 'Light, composition and detail give the images character. A subtle editorial influence complements natural moments rather than replacing them.');
put('weddings', 'styles_note', 'Eine zusammenhängende Handschrift statt wechselnder Looks. Licht, Wetter und eure Location bestimmen die Atmosphäre; eure Wünsche besprechen wir vorab.', 'One consistent approach rather than interchangeable looks. Light, weather and your venue shape the atmosphere; we discuss your wishes beforehand.');
put('weddings', 'packages_title', 'Meine Pakete', 'My packages');
alias('weddings', 'travel_note_video', 'travel_note');
const process = [
  ['Anfrage', 'Ihr nennt mir Datum, Ort und eure bisherigen Pläne. Ich prüfe den Termin.', 'Enquiry', 'Tell me your date, location and plans. I check the date.'],
  ['Kennenlernen', 'Wir sprechen über eure Feier, eure Erwartungen und meine Arbeitsweise.', 'Getting to know each other', 'We talk about your celebration, expectations and how I work.'],
  ['Angebot & Vertrag', 'Ihr bekommt ein persönliches Angebot. Umfang, Reservierung, Zahlungen und Lieferung vereinbaren wir schriftlich.', 'Offer & contract', 'You receive a personal offer. Coverage, reservation, payments and delivery are agreed in writing.'],
  ['Ablaufplanung', 'Vor dem Termin stimmen wir wichtige Programmpunkte, Wege und eure Wünsche ab.', 'Planning your day', 'Before the date, we discuss key moments, travel times and your wishes.'],
  ['Euer Hochzeitstag', 'Ich begleite euch wie vereinbart und halte eure Begegnungen und die Momente dazwischen fest.', 'Your wedding day', 'I join you as agreed and capture your encounters and the moments in between.'],
  ['Eure Galerie', 'Nach Auswahl und Bearbeitung erhaltet ihr eure Bilder in einer privaten Galerie. Den Liefertermin vereinbaren wir im Angebot.', 'Your gallery', 'After selection and editing, you receive your photographs in a private gallery. We agree delivery in your offer.'],
];
process.forEach(([title, text, titleEn, textEn], i) => { put('weddings', `process${i + 1}_title`, title, titleEn); put('weddings', `process${i + 1}_text`, text, textEn); });
const timeline = [
  ['Vor der Trauung', 'Getting Ready', 'Details, Vorfreude und die Menschen, die euch bei der Vorbereitung begleiten.', 'Before the ceremony', 'Getting ready', 'Details, anticipation and the people joining your preparations.'],
  ['Wenn ihr möchtet', 'First Look & Paarbilder', 'Ein erster gemeinsamer Moment und Zeit für entspannte Paarporträts, passend zu eurem Ablauf.', 'If you wish', 'First look & portraits', 'A first moment together and relaxed couple portraits, planned around your schedule.'],
  ['Mit Puffer geplant', 'Zeit zum Durchatmen', 'Wege, Umziehen und kurze Pausen bekommen Platz. Euer Tag muss nicht für die Kamera funktionieren.', 'With time to spare', 'Room to breathe', 'Allow time for travel, changing and breaks. Your day is not a performance for the camera.'],
  ['Zur Trauung', 'Euer Ja-Wort', 'Ich halte mich zurück und dokumentiere die Zeremonie nach den Möglichkeiten vor Ort.', 'During the ceremony', 'Your vows', 'I stay unobtrusive and document the ceremony within the arrangements at your venue.'],
  ['Danach', 'Gratulationen & Empfang', 'Umarmungen, spontane Begegnungen und die Menschen, die mit euch feiern.', 'Afterwards', 'Congratulations & reception', 'Embraces, spontaneous encounters and the people celebrating with you.'],
  ['Gemeinsam abgestimmt', 'Gruppenbilder', 'Wir besprechen vorher, welche Konstellationen euch wichtig sind und wo sie gut möglich sind.', 'Planned together', 'Group photographs', 'We discuss which groups matter to you and where we can photograph them.'],
  ['Im Verlauf der Feier', 'Essen & Reden', 'Gespräche, Reaktionen und die Stimmung zwischen den Programmpunkten.', 'During the celebration', 'Dinner & speeches', 'Conversations, reactions and the atmosphere between events.'],
  ['Nach Licht & Wetter', 'Ein Moment zu zweit', 'Für kurze Paarporträts suchen wir ein passendes Zeitfenster. Jahreszeit, Wetter und Location bestimmen das Licht.', 'Depending on light & weather', 'A moment together', 'We find a suitable window for short portraits. Light depends on the season, weather and location.'],
  ['Wie vereinbart', 'Tanz & Feier', 'Wenn der Abend Teil eurer Begleitung ist, halte ich auch Tanz, Gäste und die Partystimmung fest.', 'As agreed', 'Dancing & celebration', 'If evening coverage is included, I also capture dancing, your guests and the party atmosphere.'],
];
timeline.forEach(([time, title, text, timeEn, titleEn, textEn], i) => { put('weddings', `timeline${i + 1}_time`, time, timeEn); put('weddings', `timeline${i + 1}_title`, title, titleEn); put('weddings', `timeline${i + 1}_text`, text, textEn); });
put('home', 'step3_text', 'Am Tag selbst begleite ich euch wie besprochen. Danach wähle und bearbeite ich eure Bilder. Den Termin für eure Galerie stimmen wir vorher ab.', 'On the day, I join you as agreed. Afterwards, I select and edit your images. We agree the gallery delivery date beforehand.');
put('home', 'hero_cta', 'Jetzt anfragen', 'Enquire now');
put('about', 'heading', 'Ich bin Mario', 'I’m Mario');
put('about', 'tagline_desc', 'Ich fotografiere dokumentarisch und halte mich bei wichtigen Momenten zurück. Für Paarporträts und Shootings gebe ich euch kleine Impulse und Raum, euch natürlich zu bewegen.', 'I photograph with a documentary approach and stay in the background during important moments. For portraits and sessions, I offer gentle prompts and room to move naturally.');
[['Foto', 'Hochzeitsreportagen', 'Photo', 'Wedding stories'], ['Film', 'Bewegte Geschichten', 'Film', 'Stories in motion'], ['Tirol', 'Zuhause in Söll', 'Tyrol', 'At home in Söll'], ['Bayern', 'Für euch unterwegs', 'Bavaria', 'Where your plans take me']].forEach(([value, label, valueEn, labelEn], i) => { put('about', `stat${i + 1}_num`, value, valueEn); put('about', `stat${i + 1}_label`, label, labelEn); });
put('portrait', 'family_title', 'Familienfotografie', 'Family photography');
put('portrait', 'family_text', 'Kleine Gesten, gemeinsames Lachen und die Menschen, die dazugehören. Wir planen ein entspanntes Shooting mit Raum für Bewegung und Pausen.', 'Small gestures, shared laughter and the people who belong together. We plan a relaxed session with room to move and take breaks.');
put('portrait', 'private_title', 'Private Anlässe', 'Private occasions');
put('portrait', 'private_text', 'Ob Taufe, Geburtstag oder ein anderes persönliches Fest: Ich halte die Begegnungen zurückhaltend fest. Gewerbliche Foto- und Videoproduktionen findet ihr bei wyldworks.de.', 'Baptism, birthday or another personal celebration: I photograph your encounters unobtrusively. For commercial photo and video productions, visit wyldworks.de.');
put('animals', 'package1_title', 'Tier & Mensch', 'Animals & their people');
put('animals', 'package1_features', 'Gemeinsame Porträts mit eurem Tier\nDauer und Ort stimmen wir gemeinsam ab\nProfessionell bearbeitete Bilder\nBildumfang und Nutzung im persönlichen Angebot', 'Portraits together with your animal\nDuration and location agreed together\nProfessionally edited photographs\nImage selection and usage set out in your offer');
put('animals', 'package1_note', 'Ein Shooting passend zu euch. Sicherheit und Wohlbefinden eures Tieres haben Vorrang.', 'A session tailored to you. Your animal’s safety and wellbeing come first.');
put('animals', 'package2_title', 'Outdoor Tierfotografie', 'Outdoor animal photography');
put('animals', 'package2_features', 'Porträts und Bewegung im Freien\nEin geeigneter Ort nach gemeinsamer Abstimmung\nZeit für Pausen und euren eigenen Rhythmus\nProfessionell bearbeitete Bilder\nDauer und Bildumfang im persönlichen Angebot', 'Outdoor portraits and movement\nA suitable location agreed together\nTime for breaks and your own pace\nProfessionally edited photographs\nDuration and image selection set out in your offer');
alias('animals', 'package2_note', 'travel_note');
[
  [['place', 'Ort & Ablauf', 'Place & schedule'], ['package', 'Datum und Location', 'Date and venue'], ['travel', 'Wege gemeinsam planen', 'Plan routes together'], ['hotel', 'Zeit für eure Menschen', 'Time for your people'], ['fee', 'Realistische Zeitfenster', 'Realistic timings'], ['total', 'Individuell abgestimmt', 'Personally agreed']],
  [['place', 'Foto & Film', 'Photography & film'], ['package', 'Die passende Begleitung', 'The right coverage'], ['travel', 'Umfang nach euren Wünschen', 'Coverage to suit your wishes'], ['hotel', 'Personelle Umsetzung vorab klären', 'Agree staffing in advance'], ['fee', 'Lieferung nach Vereinbarung', 'Delivery by agreement'], ['total', 'Auf Anfrage', 'On request']],
  [['place', 'Reise & Unterkunft', 'Travel & accommodation'], ['package', 'Anreise nachvollziehbar kalkuliert', 'Travel costs calculated clearly'], ['travel', 'Reisetage nach Vereinbarung', 'Travel days by agreement'], ['hotel', 'Unterkunft bei Bedarf', 'Accommodation if needed'], ['fee', 'Alle Positionen im Angebot', 'All items listed in your offer'], ['total', 'Transparent geplant', 'Transparently planned']],
].forEach((items, i) => items.forEach(([key, de, en]) => put('destination', `example${i + 1}_${key}`, de, en)));
put('animals', 'dogs_text', 'Nicht jeder Hund sitzt still, und das muss er auch nicht. Wir planen Bewegung, Pausen und einen sicheren Ort ein. Auch ein Shooting an der Leine ist möglich.', 'Not every dog sits still, and they do not have to. We allow for movement, breaks and a safe location. A lead is fine too.');
put('animals', 'horses_text', 'Ruhige Porträts, Bewegung oder Bilder gemeinsam mit euch: Wir besprechen vorher die Gegebenheiten und das, womit sich euer Pferd wohlfühlt.', 'Quiet portraits, movement or photographs with you: we discuss the setting and what your horse feels comfortable with beforehand.');
put('animals', 'other_text', 'Auch für andere tierische Begleiter könnt ihr anfragen. Erzählt mir von eurem Tier, seiner Umgebung und davon, was bei einem sicheren Shooting wichtig ist.', 'You can enquire about other animal companions too. Tell me about your animal, its surroundings and what we need for a safe session.');
export const originalLayoutFields = fields;

export function withOriginalLayoutDefaults(document: SiteDocument): SiteDocument {
  return { ...document, stories: document.stories.map(story => { const page = story.full_slug.replace(/^pages\//, ''); return fields[page] ? { ...story, content: { ...fields[page], ...story.content } } : story; }) };
}

export function alignOriginalLayoutCopy(document: SiteDocument, baseline: SiteDocument) {
  const next = structuredClone(withOriginalLayoutDefaults(document));
  const home = next.stories.find(story => story.full_slug === 'pages/home');
  if (home?.content.original_layout_copy_version === 1) return { document: next, skipped: [] as string[] };
  const expected = applyRelaunch(baseline);
  const skipped: string[] = [];
  const update = (slug: string, values: Record<string, any>) => {
    const story = next.stories.find(story => story.full_slug === slug);
    if (!story) return;
    const actual = document.stories.find(story => story.full_slug === slug)?.content || {};
    const prior = baseline.stories.find(story => story.full_slug === slug)?.content || {};
    const previous = expected.stories.find(story => story.full_slug === slug)?.content || {};
    for (const [key, value] of Object.entries(values)) {
      if (!(key in actual) || JSON.stringify(actual[key]) === JSON.stringify(prior[key]) || JSON.stringify(actual[key]) === JSON.stringify(previous[key])) story.content[key] = value;
      else if (JSON.stringify(actual[key]) !== JSON.stringify(value)) skipped.push(slug + '.' + key);
    }
  };
  for (const [page, values] of Object.entries(fields)) update('pages/' + page, values);
  for (const story of next.stories.filter(story => story.content.component === 'faq_item' && story.full_slug.startsWith('faqs/relaunch-'))) {
    const page = story.content.relaunch_page;
    const number = Number(story.slug?.split('-').at(-1));
    const category = page === 'weddings' ? number === 4 ? 'video' : number >= 7 ? 'pakete' : 'hochzeit' : page === 'about' ? 'allgemein' : 'vorbereitung';
    const labels: Record<string, [string, string]> = { hochzeit: ['Hochzeit', 'Wedding'], video: ['Video & Film', 'Video & Film'], pakete: ['Pakete & Preise', 'Packages & pricing'], allgemein: ['Allgemein', 'General'], vorbereitung: ['Vorbereitung & Ablauf', 'Preparation & schedule'] };
    update(story.full_slug, { category_key: category, category_label_de: labels[category][0], category_label_en: labels[category][1] });
  }
  for (const story of baseline.stories.filter(story => story.content.component === 'package' && ['wedding-photo', 'wedding-video'].includes(story.content.category))) {
    const c = story.content;
    const duration = String(c.features || '').split('\n').find(line => /Stund/.test(line)) || 'Begleitung nach Vereinbarung';
    const hours = duration.match(/\d+(?:[–-]\d+)?/)?.[0];
    update(story.full_slug, { name: c.name, name_en: c.name, subtitle: /Entertainment/i.test(c.subtitle) ? 'Fotografie und Film nach Abstimmung.' : c.subtitle, subtitle_en: /entertainment/i.test(c.subtitle_en) ? 'Photography and film by agreement.' : c.subtitle_en, sort_order: c.sort_order, highlight: c.highlight, public_visible: true,
      features: [duration, 'Persönliche Abstimmung vorab', c.category === 'wedding-photo' ? 'Professionell bearbeitete Bilder; Umfang im Angebot' : 'Film, Ton und personelle Umsetzung im Angebot', 'Private Online-Galerie', 'Liefertermin nach Vereinbarung', 'Anfahrt ab Söll im persönlichen Angebot'].join('\n'),
      features_en: [hours ? `${hours} hours of ${c.category === 'wedding-photo' ? 'photography' : 'film'} coverage` : 'Coverage by agreement', 'Personal consultation beforehand', c.category === 'wedding-photo' ? 'Professionally edited images; selection agreed in your offer' : 'Film, audio and staffing agreed in your offer', 'Private online gallery', 'Delivery by agreement', 'Travel from Söll set out in your offer'].join('\n'),
    });
  }
  if (home) home.content.original_layout_copy_version = 1;
  [
    ['Wo bist du zuhause?', 'Ich lebe in Söll am Wilden Kaiser. Von hier aus könnt ihr mich für Hochzeiten und Shootings in Tirol und Bayern anfragen.', 'Where are you based?', 'I live in Söll near the Wilder Kaiser. From here, you can enquire about weddings and sessions in Tyrol and Bavaria.'],
    ['Wie arbeitest du mit Menschen vor der Kamera?', 'Bei wichtigen Momenten bleibe ich im Hintergrund. Für Porträts gebe ich kleine Impulse und lasse Raum für natürliche Bewegung.', 'How do you work with people in front of the camera?', 'I stay in the background during important moments. For portraits, I offer small prompts and room for natural movement.'],
    ['Kann ich auch andere Shootings anfragen?', 'Gerne auch Tiere, Paare, Familien und Porträts. Für gewerbliche Foto- und Videoproduktionen gibt es wyldworks.de.', 'Can I enquire about other sessions?', 'Yes: animals, couples, families and portraits too. For commercial photo and video work, visit wyldworks.de.'],
  ].forEach(([question_de, answer_de, question_en, answer_en], i) => {
    const slug = 'original-layout-about-' + i;
    if (!next.stories.some(story => story.full_slug === 'faqs/' + slug)) next.stories.push({ name: question_de, uuid: slug, slug, full_slug: 'faqs/' + slug, content: { component: 'faq_item', category_key: 'allgemein', category_label_de: 'Allgemein', category_label_en: 'General', relaunch_page: 'about', public_visible: true, sort_order: i + 1, question_de, answer_de, question_en, answer_en } });
  });
  const extras = [
    ['animals', 'bearbeitung', 'Bildauswahl & Bearbeitung', 'Image selection & editing', 'Welche Bilder bekommen wir?', 'Bildauswahl, Bearbeitung und Dateiumfang besprechen wir vor dem Shooting und halten sie im Angebot fest.', 'Which images do we receive?', 'We discuss image selection, editing and the files before the session and set them out in your offer.'],
    ['animals', 'lieferung', 'Lieferung', 'Delivery', 'Wie erhalten wir unsere Tierfotos?', 'Die Bereitstellung und den Liefertermin stimmen wir vor der Buchung ab. So wisst ihr, was ihr wann erhaltet.', 'How do we receive our animal photographs?', 'We agree delivery and timing before booking so you know what to expect and when.'],
    ['portrait', 'bearbeitung', 'Bildauswahl & Bearbeitung', 'Image selection & editing', 'Wie werden unsere Porträts bearbeitet?', 'Meine Bearbeitung bleibt natürlich und zusammenhängend. Den gewünschten Bildumfang und die Nutzung besprechen wir vorab.', 'How are our portraits edited?', 'My editing stays natural and consistent. We discuss the image selection and intended use beforehand.'],
    ['portrait', 'lieferung', 'Lieferung', 'Delivery', 'Wann bekommen wir unsere Bilder?', 'Den Liefertermin vereinbaren wir im persönlichen Angebot. Nach Auswahl und Bearbeitung stelle ich euch die vereinbarten Dateien bereit.', 'When do we receive our images?', 'We agree delivery in your personal offer. After selection and editing, I provide the agreed files.'],
    ['about', 'buchung', 'Buchung & Kennenlernen', 'Booking & consultation', 'Wie kann ich ein Shooting anfragen?', 'Schickt mir eure Idee, den gewünschten Zeitraum und den Ort. Ich prüfe die Anfrage und melde mich persönlich bei euch.', 'How can I enquire about a session?', 'Send me your idea, preferred dates and location. I review the enquiry and get back to you personally.'],
    ['about', 'technik', 'Technik & Dateien', 'Equipment & files', 'Welche Dateien und Nutzungsrechte erhalten wir?', 'Dateiformate, Umfang der Lieferung und Nutzungsrechte vereinbaren wir passend zu eurem Auftrag im Angebot.', 'Which files and usage rights do we receive?', 'We agree file formats, delivery scope and usage rights for your particular project in your offer.'],
    ['about', 'storno', 'Terminänderungen', 'Date changes', 'Was ist bei einer Terminänderung wichtig?', 'Meldet euch möglichst früh bei mir. Welche Möglichkeiten und Bedingungen gelten, richtet sich nach unserer schriftlichen Vereinbarung.', 'What if our date changes?', 'Contact me as early as possible. The available options and conditions depend on our written agreement.'],
  ];
  extras.forEach(([page, category_key, category_label_de, category_label_en, question_de, answer_de, question_en, answer_en], i) => {
    const slug = 'original-layout-faq-' + i;
    if (!next.stories.some(story => story.full_slug === 'faqs/' + slug)) next.stories.push({ name: question_de, uuid: slug, slug, full_slug: 'faqs/' + slug, content: { component: 'faq_item', relaunch_page: page, category_key, category_label_de, category_label_en, public_visible: true, sort_order: i + 10, question_de, answer_de, question_en, answer_en } });
  });
  return { document: next, skipped };
}
