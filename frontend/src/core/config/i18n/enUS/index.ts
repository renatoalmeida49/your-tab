import type { MessageSchema } from "../ptBR";

export const locale: MessageSchema = {
  common: {
    confirm: "Confirm",
    cancel: "Cancel",
    close: "Close",
  },
  subtitle: "A chord sheet, tablature and annotation builder.",
  details: [
    {
      title: "Made for beginners and advanced",
      description:
        "Tab Builder can be used by all levels of guitarists, bassists or any other stringed instrument you play.",
    },
    {
      title: "Export in PDF",
      description:
        "With PDF export you can save your chord sheet and take it anywhere.",
    },
    {
      title: "Future implementations",
      description: [
        "Basses and guitars with more strings",
        "Other string instruments",
        "Improved use of shortcuts",
      ],
    },
    {
      title: "Easy to use",
      description:
        "With shortcuts and navigation, you can quickly build a complete chord sheet. Click anywhere below to start your notes.",
    },
    {
      title: "Contact us!",
      description: "Did you see any bugs? Do you have any suggestions?",
    },
  ],
  components: {
    tabHeader: {
      songName: "Song title",
      artistName: "Artist",
      tone: "Key",
      tuning: "Tuning",
      transposeDown: "Transpose down a half step",
      transposeUp: "Transpose up a half step",
      tuningButton: "Change Tuning",
    },
    textField: {
      placeholder: "Press '/' to insert a tab or verse",
      insert: "Insert",
    },
    paste: {
      retuneConfirm:
        "The pasted tab uses a different tuning. Switch the song to its tuning? Existing tabs will be adjusted.",
      retuneLoseNotesConfirm:
        "The pasted tab uses a different tuning. Switching will erase notes of the current tabs on strings that no longer exist.",
      retuneConfirmAction: "Use the pasted tuning",
      keepTuning: "Keep the current one",
    },
    songContent: {
      insertBelow: "Insert below",
      actions: "Drag to move or click for more actions",
      duplicate: "Duplicate",
      toText: "Turn into text",
      toVerse: "Turn into chords",
      moveUp: "Move up",
      moveDown: "Move down",
      remove: "Remove",
    },
    verse: {
      placeholder: "Write the chords. 'Enter' goes to the lyrics",
    },
    menu: {
      tab: "Tab",
      text: "Text",
      verse: "Verse",
      export: "Export",
      newSong: "New song",
      newSongConfirm: "Start a new song? The current one will be erased.",
      newSongConfirmAction: "Erase and start",
      add: "Add part",
      undo: "Undo (Ctrl+Z)",
      redo: "Redo (Ctrl+Shift+Z)",
      help: "Help and shortcuts (?)",
      language: "Language",
      stage: "Stage mode",
      palette: "Commands (Ctrl+K)",
      newSongUnsavedConfirm:
        "Start a new song? Unsaved changes to the current one will be lost.",
      save: "Save",
      saving: "Saving…",
      saved: "Saved",
      saveHint: "Save to library (Ctrl+S)",
      login: "Sign in",
      account: "Your account",
      library: "My library",
      logout: "Sign out",
      logoutConfirm:
        "Sign out of your account? The current song stays in the editor.",
    },
    login: {
      title: "Sign in",
      description:
        "Sign in with your Google account to save your songs in the cloud and build playlists.",
      loading: "Loading Google sign-in…",
      signingIn: "Signing in…",
      notConfigured:
        "Sign-in is not configured yet: set GOOGLE_CLIENT_ID in backend/.env and restart the API.",
      offline: "Could not reach the server. Check that the API is running.",
      scriptFailed: "Could not load Google sign-in.",
      failed: "Could not sign in. Please try again.",
      welcome: "You're signed in. Your songs live in your library.",
    },
    library: {
      title: "My library",
      ciphers: "Songs",
      playlists: "Playlists",
      search: "Search by title or artist",
      loading: "Loading your library…",
      loadFailed: "Could not load your library.",
      retry: "Try again",
      empty:
        "No saved songs yet. Use “Save” in the top bar to keep the current song.",
      noResults: "No songs found.",
      untitled: "Untitled",
      play: "Play on stage",
      playFrom: "Play on stage from this song",
      current: "In the editor",
      updated: "Updated {date}",
      open: "Open",
      delete: "Delete",
      addToPlaylist: "Add to playlist",
      alreadyInPlaylist: "Already in this playlist",
      addedToPlaylist: "Added to playlist {name}",
      noPlaylists: "Create a playlist in the Playlists tab",
      saved: "Saved to your library",
      openConfirm:
        "Open another song? Unsaved changes to the current song will be lost.",
      openConfirmAction: "Open anyway",
      deleteConfirm:
        "Delete this song from your library? It will also leave your playlists.",
      deleteConfirmAction: "Delete",
      deleteManyConfirm:
        "Delete this song from your library? It will also leave your playlists. | Delete {n} songs from your library? They will also leave your playlists.",
      deleteSelected: "Delete ({n})",
      deleteSelectedHint: "Deletes the selected songs from your library",
      deletedMany: "Songs deleted: {n}",
      deletePlaylistConfirm:
        "Delete this playlist? The songs stay in your library.",
      newPlaylist: "New playlist name",
      createPlaylist: "Create playlist",
      playlistsEmpty: "No playlists yet. Create the first one above.",
      playlistEmpty: "Empty playlist. Add songs from the Songs tab.",
      songs: "no songs | {n} song | {n} songs",
      rename: "Rename",
      deletePlaylist: "Delete playlist",
      select: "Select",
      selectHint: "Choose songs to export or delete",
      selectAll: "All",
      cancelSelect: "Cancel",
      dragToReorder: "Drag to reorder (or use ↑/↓)",
      removeFromPlaylist: "Remove from playlist",
      errors: {
        session: "Your session expired. Sign in again to save.",
        offline: "No connection to the server.",
        generic: "Something went wrong. Please try again.",
      },
    },
    versions: {
      title: "Song versions",
      add: "New version",
      addHint: "Creates a blank version for another instrument or arrangement",
      choose: "Version",
      options: "Version options",
      rename: "Rename version",
      remove: "Delete version",
      removeConfirm: "Delete this version of the song? The others stay.",
      removeInUseConfirm:
        "Delete this version of the song? It is used in: {playlists}. After you save, those playlists will play the first version.",
    },
    share: {
      title: { playlist: "Share playlist", cipher: "Share song" },
      hint: "Anyone with the link can view and play, no account needed. The link always shows what is saved in your library. If the songs have versions for different instruments, each person picks theirs when opening it.",
      creating: "Creating the link…",
      link: "Link to share",
      copy: "Copy link",
      copied: "Link copied",
      send: "Send",
      disable: "Disable link",
      disableConfirm:
        "Disable the link? People who already have it will no longer be able to open it.",
      disabled: "Link disabled",
    },
    shared: {
      loading: "Loading…",
      missing:
        "This link does not exist or was disabled. Ask whoever shared it for a new one.",
      failed: "Could not load. Check your connection.",
      copy: "Save to my library",
      copied: "Saved to your library",
      editor: "Go to the editor",
      instrument: "What will you play?",
      onlyVersion: "Only {name}",
    },
    songFile: {
      downloadFile: "Download song file (.json)",
      downloadHint:
        "To open it on another computer or import it into another account's library.",
      openFile: "Open song file (.json)",
      openConfirm:
        "Open the file? Unsaved changes to the current song will be lost.",
      openConfirmAction: "Open anyway",
      opened: "Song opened from file",
      openedFirst:
        "The file has {count} songs: the first one was opened. To bring them all, use “Import” in the library",
      import: "Import",
      importHint:
        "Adds the songs from .json files to the library. A playlist file recreates the playlist; songs already in the library are not duplicated",
      imported: "Songs imported into the library: {count}",
      importedReused:
        "New songs in the library: {count}. Already there: {reused}",
      importedPlaylist: "Playlist {name} imported with {count} songs",
      importedPlaylistReused:
        "Playlist {name} imported with {count} songs ({reused} were already in the library)",
      importPlaylist: "Import playlist",
      importPlaylistHint:
        "Recreates a playlist downloaded from Tab Builder (.json). Songs already in the library are not duplicated",
      exportAll: "Export all",
      exportAllHint: "Downloads every song in the library as a .json file",
      exportSelected: "Export ({n})",
      exportSelectedHint: "Downloads the selected songs as a .json file",
      exportPlaylist: "Download the playlist (.json)",
      errors: {
        invalid: "Invalid file: it isn't a Tab Builder song file",
        newer:
          "File made by a newer version of Tab Builder. Reload the page and try again",
        empty: "The file has no songs",
      },
    },
    palette: {
      title: "Command palette",
      placeholder: "Type a command…",
      empty: "No commands found",
      add: "Add",
      undo: "Undo",
      redo: "Redo",
      save: "Save to library",
      export: "Export song (PDF or .json)",
      library: "Open my library",
      login: "Sign in with Google",
      logout: "Sign out",
      playPlaylist: "Play playlist on stage",
    },
    stage: {
      title: "Stage mode",
      untitled: "Untitled",
      empty: "The song is still empty.",
      controls: "Stage mode controls",
      back: "Back to editor",
      smaller: "Smaller text (-)",
      bigger: "Bigger text (+)",
      slower: "Scroll slower",
      faster: "Scroll faster",
      play: "Auto-scroll (Space)",
      pause: "Pause scrolling (Space)",
      speed: "Scroll speed",
      previous: "Previous song (←)",
      next: "Next song (→)",
      setlist: "Song list and playlists",
      closeSetlist: "Close list",
      more: "Key, text size and speed",
      position: "{n} of {total}",
      upNext: "Up next",
      end: "End of playlist",
      loading: "Loading playlist…",
      playlists: "Playlists",
      otherPlaylists: "Play another playlist",
      loginHint: "Sign in to play your playlists.",
      noPlaylists: "No playlists with songs yet.",
      playlistEmpty: "This playlist has no songs to play",
    },
    export: {
      title: "Export song",
      preview: "PDF preview",
      generating: "Generating the PDF…",
      error: "Could not generate the PDF. Please try again.",
      fileName: "File name",
      download: "Download PDF",
      size: "Text size",
      sizes: { small: "S", medium: "M", large: "L" },
      sizeNames: { small: "Small", medium: "Medium", large: "Large" },
      fitToPage: "Fit to one page",
      fitted: "Scaled down to {percent}% to fit on one page.",
      notFitted: "Doesn't fit on one page even at {percent}%.",
      manyPages:
        "The PDF takes more than one page. Check “Fit to one page” to try to fit it on one.",
    },
    confirm: {
      title: "Are you sure?",
    },
    help: {
      title: "Help and shortcuts",
      shortcutsTitle: "Shortcuts",
      shortcuts: [
        {
          keys: "/",
          description:
            "In a text field, opens the picker to insert a tab or verse",
        },
        {
          keys: "↑+↓",
          description: "Moves the cursor between parts, keeping the column",
        },
        {
          keys: "Alt+→",
          description:
            "In a tab, opens a column at the cursor on every string (Alt+← removes an empty column)",
        },
        {
          keys: "Backspace",
          description:
            "At the start of a line, joins it with the one above (Delete, at the end, joins the one below). On chords, turns them into text",
        },
        {
          keys: "Enter",
          description:
            "Splits the line at the cursor; chords above it go along with the lyrics",
        },
        {
          keys: "Shift+Enter",
          description: "Breaks the line without leaving the text block",
        },
        {
          keys: "Ctrl+Shift+↑/↓",
          description: "Moves the line (or the selected lines)",
        },
        {
          keys: "Ctrl+D",
          description: "Duplicates the line (or the selected lines)",
        },
        {
          keys: "Drag",
          description:
            "From one line to another (or from the margin), selects whole lines",
        },
        {
          keys: "Esc",
          description:
            "Selects the current line; Shift+↑/↓ also selects and extends the selection",
        },
        {
          keys: "Shift+Click",
          description: "Selects the lines up to the clicked one",
        },
        {
          keys: "Ctrl+A",
          description: "Selects the line's text; again, selects the whole song",
        },
        {
          keys: "Delete",
          description:
            "With lines selected, deletes them all (Ctrl+C and Ctrl+X copy and cut)",
        },
        { keys: "Ctrl+Z", description: "Undoes the last change" },
        { keys: "Ctrl+Shift+Z", description: "Redoes the undone change" },
        { keys: "Ctrl+S", description: "Saves the song to your library" },
        { keys: "Ctrl+K", description: "Opens the command palette" },
        { keys: "?", description: "Opens this help" },
      ],
    },
    emptyState: {
      title: "Start your song",
      description:
        "Fill in the title and artist above and pick the first part.",
      textHint: "Lyrics, sections and notes",
      verseHint: "Chords aligned with the lyrics",
      tabHint: "Tablature on the instrument strings",
      pasteTip: "pastes a song copied from another site, with tabs and chords",
      openFile: "Open song file (.json)",
      openFileHint: "A song exported by Tab Builder itself",
      tip: "in a text field inserts a tab or verse without leaving the keyboard",
    },
    theme: {
      toggle: "Toggle theme",
      system: "System theme",
      light: "Light theme",
      dark: "Dark theme",
    },
    toast: {
      partRemoved: "Part removed",
      partsRemoved: "Parts removed",
      undo: "Undo",
    },
    tuning: {
      guitar: "Acoustic guitar",
      electric: "Electric guitar",
      bass: "Bass",
      ukulele: "Ukulele",
      stringCount: "Number of strings",
      quickTuning: "Quick tuning",
      strings: "Strings (highest to lowest)",
      loseNotesConfirmAction: "Change tuning",
      loseNotesConfirm:
        "Some tabs have notes on strings that don't exist in the new tuning. Those notes will be erased. Continue?",
      presets: {
        defaultTuning: "Standard",
        halfTuning: "Half step down",
        oneTune: "Whole step down",
        dropDTuning: "Drop D",
        dropCTuning: "Drop C",
        dropATuning: "Drop A",
      },
    },
  },
};
