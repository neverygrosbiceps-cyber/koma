// Interface languages. The phone's own language is used, falling back to English.
// Each row: English, French, Spanish, Portuguese, German, Japanese.
const CODES = ['en', 'fr', 'es', 'pt', 'de', 'ja'];
const WORDS = {
  add: ['Add manga', 'Ajouter', 'Añadir', 'Adicionar', 'Hinzufügen', '追加'],
  addFolder: ['Add a folder of images', 'Ajouter un dossier d’images', 'Añadir una carpeta de imágenes', 'Adicionar uma pasta de imagens', 'Bilderordner hinzufügen', '画像フォルダを追加'],
  settings: ['Settings', 'Réglages', 'Ajustes', 'Ajustes', 'Einstellungen', '設定'],
  welcome: ['Manga, cut to fit your phone', 'Vos mangas, à la taille du téléphone', 'Manga a la medida de tu móvil', 'Mangá na medida do seu celular', 'Manga, passend für dein Handy', 'マンガをスマホにぴったりに'],
  welcomeText: ['Read whole pages with bigger lettering, or turn your phone sideways to see panels large.', 'Lisez des pages entières avec un texte agrandi, ou tournez le téléphone pour voir les cases en grand.', 'Lee páginas enteras con letras más grandes o gira el móvil para ver las viñetas en grande.', 'Leia páginas inteiras com letras maiores ou vire o celular para ver os quadros grandes.', 'Lies ganze Seiten mit größerer Schrift oder dreh das Handy, um die Panels groß zu sehen.', '文字を大きくしてページ全体を読むか、横向きにしてコマを大きく表示できます。'],
  step1: ['On your computer, zip a folder of pages, or use a .cbz. Folders inside become chapters.', 'Sur votre ordinateur, compressez un dossier de pages en zip, ou prenez un .cbz. Les dossiers deviennent des chapitres.', 'En tu ordenador, comprime una carpeta de páginas en zip o usa un .cbz. Las carpetas serán capítulos.', 'No computador, compacte uma pasta de páginas em zip ou use um .cbz. As pastas viram capítulos.', 'Packe am Computer einen Ordner mit Seiten als Zip oder nimm eine .cbz. Ordner darin werden zu Kapiteln.', 'パソコンでページのフォルダをzipにするか、.cbzを用意します。中のフォルダは章になります。'],
  step2: ['Send it to your phone, for example with LocalSend or AirDrop, and save it to Files.', 'Envoyez-le sur le téléphone, par LocalSend ou AirDrop par exemple, et enregistrez-le dans Fichiers.', 'Envíala al móvil, por ejemplo con LocalSend o AirDrop, y guárdala en Archivos.', 'Envie para o celular, por exemplo com LocalSend ou AirDrop, e salve em Arquivos.', 'Schick sie aufs Handy, etwa mit LocalSend oder AirDrop, und sichere sie in Dateien.', 'LocalSendやAirDropなどでスマホに送り、「ファイル」に保存します。'],
  step3: ['Tap Add manga and choose the file.', 'Touchez Ajouter et choisissez le fichier.', 'Toca Añadir y elige el archivo.', 'Toque em Adicionar e escolha o arquivo.', 'Tippe auf Hinzufügen und wähle die Datei.', '「追加」をタップしてファイルを選びます。'],
  installTitle: ['Put Koma on your Home Screen first', 'Ajoutez d’abord Koma à l’écran d’accueil', 'Primero añade Koma a la pantalla de inicio', 'Primeiro adicione o Koma à Tela de Início', 'Leg Koma zuerst auf den Home-Bildschirm', '先にホーム画面へ追加してください'],
  installText: ['Tap Share, then Add to Home Screen, and open it from there. Books added in the browser don’t carry over.', 'Touchez Partager, puis Sur l’écran d’accueil, et ouvrez l’app depuis là. Les livres ajoutés dans le navigateur ne suivent pas.', 'Toca Compartir y luego Añadir a pantalla de inicio, y ábrela desde ahí. Los libros añadidos en el navegador no se traspasan.', 'Toque em Compartilhar, depois em Adicionar à Tela de Início, e abra por lá. Livros adicionados no navegador não são transferidos.', 'Tippe auf Teilen, dann auf Zum Home-Bildschirm, und öffne Koma von dort. Im Browser hinzugefügte Bücher werden nicht übernommen.', '共有から「ホーム画面に追加」を選び、そこから開いてください。ブラウザで追加した本は引き継がれません。'],
  unsaved: ['This browser won’t let Koma save books. They’ll be gone when you close this page.', 'Ce navigateur empêche Koma d’enregistrer les livres. Ils disparaîtront à la fermeture de la page.', 'Este navegador no deja que Koma guarde libros. Desaparecerán al cerrar la página.', 'Este navegador não deixa o Koma salvar livros. Eles somem ao fechar a página.', 'Dieser Browser lässt Koma keine Bücher sichern. Sie sind weg, wenn du die Seite schließt.', 'このブラウザでは本を保存できません。ページを閉じると消えます。'],
  library: ['Library', 'Bibliothèque', 'Biblioteca', 'Biblioteca', 'Bibliothek', 'ライブラリ'],
  back: ['Back', 'Retour', 'Atrás', 'Voltar', 'Zurück', '戻る'],
  options: ['Options for {title}', 'Options de {title}', 'Opciones de {title}', 'Opções de {title}', 'Optionen für {title}', '{title}のオプション'],
  start: ['Start reading', 'Commencer', 'Empezar a leer', 'Começar a ler', 'Lesen', '読みはじめる'],
  continue: ['Continue', 'Continuer', 'Continuar', 'Continuar', 'Weiterlesen', '続きを読む'],
  reading: ['Reading', 'En cours', 'Leyendo', 'Lendo', 'Aktuell', '読書中'],
  read: ['Read', 'Lu', 'Leído', 'Lido', 'Gelesen', '既読'],
  pageOne: ['{n} page', '{n} page', '{n} página', '{n} página', '{n} Seite', '{n}ページ'],
  pageMany: ['{n} pages', '{n} pages', '{n} páginas', '{n} páginas', '{n} Seiten', '{n}ページ'],
  chapters: ['{n} chapters', '{n} chapitres', '{n} capítulos', '{n} capítulos', '{n} Kapitel', '全{n}章'],
  chapter: ['Chapter', 'Chapitre', 'Capítulo', 'Capítulo', 'Kapitel', '章'],
  opening: ['Opening pages', 'Premières pages', 'Páginas iniciales', 'Páginas iniciais', 'Erste Seiten', '冒頭'],
  pageOf: ['Page {n} of {of}', 'Page {n} sur {of}', 'Página {n} de {of}', 'Página {n} de {of}', 'Seite {n} von {of}', '{of}ページ中{n}ページ'],
  chapterPage: ['{chapter}, page {n}', '{chapter}, page {n}', '{chapter}, página {n}', '{chapter}, página {n}', '{chapter}, Seite {n}', '{chapter} {n}ページ'],
  page: ['Page', 'Page', 'Página', 'Página', 'Seite', 'ページ'],
  prevChapter: ['Previous chapter', 'Chapitre précédent', 'Capítulo anterior', 'Capítulo anterior', 'Voriges Kapitel', '前の章'],
  nextChapter: ['Next chapter', 'Chapitre suivant', 'Capítulo siguiente', 'Próximo capítulo', 'Nächstes Kapitel', '次の章'],
  size: ['Size', 'Taille', 'Tamaño', 'Tamanho', 'Größe', 'サイズ'],
  move: ['Move by', 'Défilement', 'Avanzar', 'Avançar', 'Blättern', '移動方法'],
  scrolling: ['Scrolling', 'Vertical', 'Desplazar', 'Rolar', 'Scrollen', 'スクロール'],
  swiping: ['Swiping', 'Balayage', 'Deslizar', 'Deslizar', 'Wischen', 'スワイプ'],
  from: ['Read from', 'Sens', 'Leer desde', 'Ler da', 'Lesen von', '読む方向'],
  right: ['Right', 'Droite', 'Derecha', 'Direita', 'Rechts', '右から'],
  left: ['Left', 'Gauche', 'Izquierda', 'Esquerda', 'Links', '左から'],
  atOnce: ['Panels at once', 'Cases par écran', 'Viñetas a la vez', 'Quadros por vez', 'Panels je Seite', 'コマ数'],
  background: ['Background', 'Fond', 'Fondo', 'Fundo', 'Hintergrund', '背景'],
  black: ['Black', 'Noir', 'Negro', 'Preto', 'Schwarz', '黒'],
  white: ['White', 'Blanc', 'Blanco', 'Branco', 'Weiß', '白'],
  lettering: ['Lettering', 'Texte', 'Texto', 'Texto', 'Schrift', '文字'],
  normal: ['Normal', 'Normal', 'Normal', 'Normal', 'Normal', '標準'],
  big: ['Big', 'Grand', 'Grande', 'Grande', 'Groß', '大'],
  huge: ['Huge', 'Énorme', 'Enorme', 'Enorme', 'Riesig', '特大'],
  cut: ['Cut pages into panels', 'Découper les pages en cases', 'Cortar páginas en viñetas', 'Cortar páginas em quadros', 'Seiten in Panels schneiden', 'ページをコマに分割'],
  sound: ['Sound effects', 'Effets sonores', 'Efectos de sonido', 'Efeitos sonoros', 'Soundeffekte', '効果音'],
  look: ['Appearance', 'Apparence', 'Aspecto', 'Aparência', 'Darstellung', '外観'],
  auto: ['Auto', 'Auto', 'Auto', 'Auto', 'Auto', '自動'],
  light: ['Light', 'Clair', 'Claro', 'Claro', 'Hell', 'ライト'],
  dark: ['Dark', 'Sombre', 'Oscuro', 'Escuro', 'Dunkel', 'ダーク'],
  storage: ['Space used', 'Espace utilisé', 'Espacio usado', 'Espaço usado', 'Belegter Speicher', '使用容量'],
  privacy: ['Your manga never leaves this phone.', 'Vos mangas ne quittent jamais ce téléphone.', 'Tus mangas nunca salen de este móvil.', 'Seus mangás nunca saem deste celular.', 'Deine Manga verlassen dieses Handy nie.', 'マンガがこの端末の外に送られることはありません。'],
  hint: ['Double-tap the middle for settings', 'Touchez deux fois au centre pour les réglages', 'Toca dos veces el centro para ver los ajustes', 'Toque duas vezes no centro para os ajustes', 'Doppeltippe in die Mitte für Einstellungen', '中央をダブルタップで設定'],
  title: ['Title', 'Titre', 'Título', 'Título', 'Titel', 'タイトル'],
  save: ['Save title', 'Enregistrer', 'Guardar título', 'Salvar título', 'Titel sichern', 'タイトルを保存'],
  remove: ['Remove from phone', 'Supprimer du téléphone', 'Eliminar del móvil', 'Remover do celular', 'Vom Handy löschen', '端末から削除'],
  sure: ['Tap again to remove', 'Touchez encore pour supprimer', 'Toca otra vez para eliminar', 'Toque de novo para remover', 'Zum Löschen erneut tippen', 'もう一度タップで削除'],
  removed: ['Removed {title}', '{title} supprimé', '{title} eliminado', '{title} removido', '{title} gelöscht', '{title}を削除しました'],
  close: ['Close', 'Fermer', 'Cerrar', 'Fechar', 'Schließen', '閉じる'],
  done: ['Done', 'OK', 'Listo', 'OK', 'Fertig', '完了'],
  cancel: ['Cancel', 'Annuler', 'Cancelar', 'Cancelar', 'Abbrechen', 'キャンセル'],
  opening1: ['Opening files', 'Ouverture des fichiers', 'Abriendo archivos', 'Abrindo arquivos', 'Dateien werden geöffnet', 'ファイルを開いています'],
  moment: ['This can take a moment.', 'Cela peut prendre un moment.', 'Puede tardar un momento.', 'Isso pode levar um momento.', 'Das kann einen Moment dauern.', '少し時間がかかります。'],
  preparing: ['Preparing page {n} of {of}', 'Préparation de la page {n} sur {of}', 'Preparando página {n} de {of}', 'Preparando página {n} de {of}', 'Seite {n} von {of} wird vorbereitet', '{of}ページ中{n}ページを準備中'],
  keepOpen: ['Keep Koma open until this finishes.', 'Gardez Koma ouvert jusqu’à la fin.', 'No cierres Koma hasta que termine.', 'Mantenha o Koma aberto até terminar.', 'Lass Koma geöffnet, bis es fertig ist.', '完了するまでKomaを開いたままにしてください。'],
  addedOne: ['Added {title}', '{title} ajouté', '{title} añadido', '{title} adicionado', '{title} hinzugefügt', '{title}を追加しました'],
  addedMany: ['Added {n} books', '{n} livres ajoutés', '{n} libros añadidos', '{n} livros adicionados', '{n} Bücher hinzugefügt', '{n}冊を追加しました'],
  problems: ['Some files had problems', 'Certains fichiers posent problème', 'Hubo problemas con algunos archivos', 'Alguns arquivos tiveram problemas', 'Probleme mit einigen Dateien', '一部のファイルに問題があります'],
  incomplete: ['A book is incomplete', 'Un livre est incomplet', 'Hay un libro incompleto', 'Um livro está incompleto', 'Ein Buch ist unvollständig', '未完了の本があります'],
  damaged: ['This book is damaged. Remove it and add it again.', 'Ce livre est endommagé. Supprimez-le et ajoutez-le à nouveau.', 'Este libro está dañado. Elimínalo y vuelve a añadirlo.', 'Este livro está danificado. Remova e adicione de novo.', 'Dieses Buch ist beschädigt. Lösche es und füge es erneut hinzu.', 'この本は破損しています。削除してもう一度追加してください。'],
  failed: ['Those files couldn’t be added. Try again.', 'Impossible d’ajouter ces fichiers. Réessayez.', 'No se pudieron añadir esos archivos. Inténtalo de nuevo.', 'Não foi possível adicionar esses arquivos. Tente de novo.', 'Die Dateien konnten nicht hinzugefügt werden. Versuch es erneut.', 'ファイルを追加できませんでした。もう一度お試しください。'],
  notZip: ['{name} isn’t a zip file Koma can open.', 'Koma ne peut pas ouvrir {name}.', 'Koma no puede abrir {name}.', 'O Koma não consegue abrir {name}.', 'Koma kann {name} nicht öffnen.', '{name}を開けません。'],
  noUnpack: ['{name} couldn’t be unpacked.', '{name} n’a pas pu être décompressé.', 'No se pudo descomprimir {name}.', 'Não foi possível descompactar {name}.', '{name} konnte nicht entpackt werden.', '{name}を展開できませんでした。'],
  noImages: ['{name} has no images in it.', '{name} ne contient aucune image.', '{name} no contiene imágenes.', '{name} não contém imagens.', '{name} enthält keine Bilder.', '{name}に画像がありません。'],
  isRar: ['{name} is a RAR or 7z file. Unpack it on your computer and send it as a zip.', '{name} est un fichier RAR ou 7z. Décompressez-le sur l’ordinateur et envoyez-le en zip.', '{name} es un archivo RAR o 7z. Descomprímelo en el ordenador y envíalo como zip.', '{name} é um arquivo RAR ou 7z. Descompacte no computador e envie como zip.', '{name} ist eine RAR- oder 7z-Datei. Entpacke sie am Computer und schick sie als Zip.', '{name}はRARまたは7zです。パソコンで展開し、zipにして送ってください。'],
  isPdf: ['{name} is a PDF. Koma reads zip, cbz and image files.', '{name} est un PDF. Koma lit les fichiers zip, cbz et images.', '{name} es un PDF. Koma lee archivos zip, cbz e imágenes.', '{name} é um PDF. O Koma lê arquivos zip, cbz e imagens.', '{name} ist ein PDF. Koma liest Zip-, CBZ- und Bilddateien.', '{name}はPDFです。対応形式はzip、cbz、画像です。'],
  notImage: ['{name} isn’t a zip or an image.', '{name} n’est ni un zip ni une image.', '{name} no es un zip ni una imagen.', '{name} não é um zip nem uma imagem.', '{name} ist weder Zip noch Bild.', '{name}はzipでも画像でもありません。'],
  leftOut: ['{title}: {n} unreadable pages were left out.', '{title} : {n} pages illisibles ont été ignorées.', '{title}: se omitieron {n} páginas ilegibles.', '{title}: {n} páginas ilegíveis foram ignoradas.', '{title}: {n} unlesbare Seiten wurden ausgelassen.', '{title}：読み込めない{n}ページを除きました。'],
  noSpace: ['There isn’t enough space for {title}. Remove a book and add it again.', 'Pas assez d’espace pour {title}. Supprimez un livre et réessayez.', 'No hay espacio para {title}. Elimina un libro y vuelve a añadirlo.', 'Não há espaço para {title}. Remova um livro e adicione de novo.', 'Nicht genug Speicher für {title}. Lösche ein Buch und versuch es erneut.', '{title}の空き容量が足りません。本を削除してもう一度追加してください。'],
  noPages: ['None of the pages in {title} could be read.', 'Aucune page de {title} n’a pu être lue.', 'No se pudo leer ninguna página de {title}.', 'Nenhuma página de {title} pôde ser lida.', 'Keine Seite von {title} konnte gelesen werden.', '{title}のページを読み込めませんでした。'],
  noSave: ['{title} couldn’t be saved. Try adding it again.', '{title} n’a pas pu être enregistré. Réessayez.', 'No se pudo guardar {title}. Vuelve a añadirlo.', 'Não foi possível salvar {title}. Adicione de novo.', '{title} konnte nicht gesichert werden. Versuch es erneut.', '{title}を保存できませんでした。もう一度追加してください。'],
  stopped: ['Adding {title} stopped early. Everything before {chapter} was kept. To get the rest, remove the book and add it again.', 'L’ajout de {title} s’est arrêté. Tout ce qui précède {chapter} est conservé. Pour la suite, supprimez le livre et ajoutez-le à nouveau.', 'La carga de {title} se interrumpió. Se conservó todo lo anterior a {chapter}. Para el resto, elimina el libro y vuelve a añadirlo.', 'A adição de {title} parou antes do fim. Tudo antes de {chapter} foi mantido. Para o resto, remova o livro e adicione de novo.', 'Das Hinzufügen von {title} brach ab. Alles vor {chapter} wurde behalten. Für den Rest lösche das Buch und füge es erneut hinzu.', '{title}の追加が途中で止まりました。{chapter}より前は保存されています。続きを読むには削除してもう一度追加してください。'],
  driveAdd: ['Add this folder', 'Ajouter ce dossier', 'Añadir esta carpeta', 'Adicionar esta pasta', 'Diesen Ordner hinzufügen', 'このフォルダを追加'],
  driveHint: ['Tap a zip to add it, or open a folder.', 'Touchez un zip pour l’ajouter, ou ouvrez un dossier.', 'Toca un zip para añadirlo o abre una carpeta.', 'Toque em um zip para adicionar ou abra uma pasta.', 'Tippe auf ein Zip, um es hinzuzufügen, oder öffne einen Ordner.', 'zipをタップして追加するか、フォルダを開きます。'],
  driveEmpty: ['No manga here. Koma shows folders, zip, cbz and image files.', 'Aucun manga ici. Koma affiche les dossiers, zip, cbz et images.', 'Aquí no hay manga. Koma muestra carpetas, zip, cbz e imágenes.', 'Nenhum mangá aqui. O Koma mostra pastas, zip, cbz e imagens.', 'Hier ist kein Manga. Koma zeigt Ordner, Zip-, CBZ- und Bilddateien.', 'マンガがありません。フォルダ、zip、cbz、画像が表示されます。'],
  driveImages: ['Images: {n}', 'Images : {n}', 'Imágenes: {n}', 'Imagens: {n}', 'Bilder: {n}', '画像: {n}'],
  driveOff: ['Disconnect', 'Déconnecter', 'Desconectar', 'Desconectar', 'Trennen', '接続を解除'],
  driveRefused: ['Google Drive wasn’t connected.', 'Google Drive n’a pas été connecté.', 'No se conectó Google Drive.', 'O Google Drive não foi conectado.', 'Google Drive wurde nicht verbunden.', 'Google Driveに接続できませんでした。'],
  driveTrouble: ['Google Drive didn’t answer. Check your connection and try again.', 'Google Drive ne répond pas. Vérifiez la connexion et réessayez.', 'Google Drive no responde. Revisa la conexión e inténtalo de nuevo.', 'O Google Drive não respondeu. Verifique a conexão e tente de novo.', 'Google Drive antwortet nicht. Prüfe die Verbindung und versuch es erneut.', 'Google Driveに接続できません。通信状況を確認してもう一度お試しください。'],
  driveExpired: ['Google needs you to connect again. Tap Google Drive.', 'Google demande une nouvelle connexion. Touchez Google Drive.', 'Google pide que te conectes de nuevo. Toca Google Drive.', 'O Google pede uma nova conexão. Toque em Google Drive.', 'Google braucht eine neue Anmeldung. Tippe auf Google Drive.', 'もう一度接続が必要です。「Google Drive」をタップしてください。'],
  pagesFrom: ['Pages from {date}', 'Pages du {date}', 'Páginas del {date}', 'Páginas de {date}', 'Seiten vom {date}', '{date}のページ'],
};

const pick = () => {
  for (const l of globalThis.navigator?.languages || []) {
    const i = CODES.indexOf(l.slice(0, 2).toLowerCase());
    if (i >= 0) return i;
  }
  return 0;
};
const lang = pick();
export const code = CODES[lang];

export function t(key, values = {}) {
  return WORDS[key][lang].replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
}
export const pages = n => t(n === 1 ? 'pageOne' : 'pageMany', { n });

/** Fills in every element marked data-t (text) or data-label (spoken label). */
export function translate(root) {
  root.lang = code;
  for (const e of root.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of root.querySelectorAll('[data-label]')) e.setAttribute('aria-label', t(e.dataset.label));
}
export const _words = WORDS;
