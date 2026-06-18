import { useState, useEffect, useRef } from 'react';
import { supabase } from './supabase';
import { Sparkles, Send, X, Clock, Play, Pause, ArrowLeft, Search } from 'lucide-react';
import noteSvg from './assets/note.svg';
import pencilSvg from './assets/pencil.svg';

interface JournalEntry {
  id: string;
  created_at: string;
  template_id: string; // 'note', 'apology', 'love', 'song', 'youtube'
  display_text: string;
  bg_style: string; // mood tag
  content: {
    text?: string;
    to?: string;
    from?: string;
    message?: string;
    songTitle?: string;
    songArtist?: string;
    songCoverUrl?: string;
    songPreviewUrl?: string;
    youtubeUrl?: string;
    youtubeVideoId?: string;
  };
}

interface SpotifyTrack {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  previewUrl: string;
}

const MOODS = ['biasa', 'senang', 'sedih', 'lelah', 'marah', 'khawatir', 'tenang', 'bingung'];

const TEMPLATES = [
  { id: 'note', label: '📝 Note' },
  { id: 'apology', label: '🙏 Apology' },
  { id: 'love', label: '❤️ Love' },
  { id: 'song', label: '🎵 Song' },
  { id: 'youtube', label: '▶️ YouTube' }
];

// Extract YouTube Video ID from various URL formats
const getYoutubeVideoId = (url: string): string | null => {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

// Formatter for Apology preview date
const getPreviewDate = () => {
  const options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
  return new Date().toLocaleDateString('en-US', options);
};

// Reading time calculator
const getReadingTime = (text: string): string => {
  const words = text.trim().split(/\s+/).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} menit`;
};

// Relative time calculator
const getRelativeTime = (dateStr: string): string => {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'baru saja';
  if (diffMins < 60) return `${diffMins} menit lalu`;
  if (diffHours < 24) return `${diffHours} jam lalu`;
  return `${diffDays} hari lalu`;
};

// Global audio helper to ensure only one audio plays at a time

function App() {
  const [activeTab, setActiveTab] = useState<'feed' | 'write'>('feed');
  const [showPopup, setShowPopup] = useState(false);
  const [isExitingPopup, setIsExitingPopup] = useState(false);
  const [popupText, setPopupText] = useState('Semoga harimu menyenangkan!');
  const [isLoadingPopup, setIsLoadingPopup] = useState(false);
  
  // Feed/Journals
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'hari-ini' | 'selamanya' | 'cerita-saya'>('hari-ini');
  const [searchQuery, setSearchQuery] = useState('');

  // Single Note Hash Routing
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [singleJournal, setSingleJournal] = useState<JournalEntry | null>(null);
  const [isLoadingSingle, setIsLoadingSingle] = useState(false);

  // Form
  const [selectedTpl, setSelectedTpl] = useState('note');
  const [selectedMood, setSelectedMood] = useState('biasa');
  const [newEncouragement, setNewEncouragement] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Admin mode
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');

  // Note fields
  const [noteText, setNoteText] = useState('');

  // Apology fields
  const [apologyTo, setApologyTo] = useState('');
  const [apologyMsg, setApologyMsg] = useState('');
  const [apologyFrom, setApologyFrom] = useState('');

  // Love fields
  const [loveMsg, setLoveMsg] = useState('');
  const [loveFrom, setLoveFrom] = useState('');

  // Song search fields (using iTunes backend)
  const [songSearchQuery, setSongSearchQuery] = useState('');
  const [songResults, setSongResults] = useState<SpotifyTrack[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<SpotifyTrack | null>(null);
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);
  const [songMsg, setSongMsg] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Global audio helper to ensure only one audio plays at a time
let globalAudio: HTMLAudioElement | null = null;
let globalSetPlaying: ((isPlaying: boolean) => void) | null = null;

// Compact Audio Player Component
function AudioPlayer({ previewUrl, coverUrl }: { previewUrl: string; coverUrl: string }) {
  const [isPlaying, setIsPlaying] = useState(false);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (globalAudio && globalAudio.src === previewUrl) {
      if (isPlaying) {
        globalAudio.pause();
        setIsPlaying(false);
      } else {
        if (globalSetPlaying) globalSetPlaying(false);
        globalAudio.play();
        setIsPlaying(true);
        globalSetPlaying = setIsPlaying;
      }
    } else {
      if (globalAudio) {
        globalAudio.pause();
        if (globalSetPlaying) globalSetPlaying(false);
      }
      const audio = new Audio(previewUrl);
      audio.volume = 0.4;
      audio.play();
      globalAudio = audio;
      setIsPlaying(true);
      globalSetPlaying = setIsPlaying;

      audio.onended = () => {
        setIsPlaying(false);
        if (globalAudio === audio) {
          globalAudio = null;
          globalSetPlaying = null;
        }
      };
    }
  };

  useEffect(() => {
    return () => {
      if (globalAudio && globalAudio.src === previewUrl) {
        globalAudio.pause();
        globalAudio = null;
        globalSetPlaying = null;
      }
    };
  }, [previewUrl]);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.25rem 0' }}>
      <div style={{ position: 'relative', width: '36px', height: '36px' }}>
        <img
          src={coverUrl || 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=100&auto=format&fit=crop&q=60'}
          alt="CD Cover"
          className={`spinning-record ${isPlaying ? '' : 'paused'}`}
          style={{ width: '36px', height: '36px', borderRadius: '50%', border: '1.5px solid #222', objectFit: 'cover' }}
        />
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '8px', height: '8px', backgroundColor: '#faf9f6', borderRadius: '50%', border: '1.5px solid #222' }} />
      </div>
      <button 
        type="button"
        className="btn-icon-only" 
        onClick={togglePlay}
        style={{ width: '28px', height: '28px', padding: 0 }}
      >
        {isPlaying ? <Pause size={10} /> : <Play size={10} />}
      </button>
    </div>
  );
}

  // YouTube fields
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeMsg, setYoutubeMsg] = useState('');
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);

  // Toast helper
  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Close popup
  const handleClosePopup = () => {
    setIsExitingPopup(true);
    setTimeout(() => {
      setShowPopup(false);
      setIsExitingPopup(false);
    }, 450);
  };

  // Fetch random encouragement
  const fetchRandomEncouragement = async () => {
    setIsLoadingPopup(true);
    try {
      const { count, error: countError } = await supabase
        .from('encouragements')
        .select('*', { count: 'exact', head: true });

      if (countError) throw countError;

      if (count && count > 0) {
        const randomIndex = Math.floor(Math.random() * count);
        const { data, error: fetchError } = await supabase
          .from('encouragements')
          .select('text')
          .range(randomIndex, randomIndex)
          .single();

        if (fetchError) throw fetchError;
        if (data) setPopupText(data.text);
      }
    } catch (err) {
      console.error(err);
      const defaultEncouragements = [
        'Kamu sudah berjuang dengan sangat baik hari ini. Istirahat yang cukup ya!',
        'Tidak apa-apa merasa lelah, esok adalah hari baru yang penuh dengan kemungkinan baru.',
        'Ingatlah bahwa kamu berharga, terlepas dari apa pun pencapaianmu hari ini.',
        'Badai pasti berlalu, tetap semangat!',
        'Terima kasih sudah bertahan sampai detik ini. Proud of you!'
      ];
      setPopupText(defaultEncouragements[Math.floor(Math.random() * defaultEncouragements.length)]);
    } finally {
      setIsLoadingPopup(false);
    }
  };

  // Fetch journals
  const fetchJournals = async () => {
    if (selectedNoteId) return;

    setIsLoadingFeed(true);
    try {
      let query = supabase.from('journals').select('*');
      
      if (activeFilter === 'hari-ini') {
        const today = new Date();
        today.setHours(0,0,0,0);
        query = query.gte('created_at', today.toISOString());
      } else if (activeFilter === 'cerita-saya') {
        const myNotes = JSON.parse(localStorage.getItem('my_submitted_notes') || '[]');
        const now = Date.now();
        const cleanNotes = myNotes.filter((n: any) => n.expires_at > now);
        localStorage.setItem('my_submitted_notes', JSON.stringify(cleanNotes));
        
        const ids = cleanNotes.map((n: any) => n.id);
        if (ids.length === 0) {
          setJournals([]);
          setIsLoadingFeed(false);
          return;
        }
        query = query.in('id', ids);
      }
      
      const { data, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;
      setJournals(data || []);
    } catch (err) {
      console.error(err);
      showToast('Gagal memuat cerita.');
    } finally {
      setIsLoadingFeed(false);
    }
  };

  // Fetch single note by ID
  const fetchSingleJournal = async (id: string) => {
    setIsLoadingSingle(true);
    try {
      const { data, error } = await supabase
        .from('journals')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      setSingleJournal(data);
    } catch (err) {
      console.error(err);
      showToast('Gagal memuat cerita atau cerita tidak ditemukan.');
      window.location.hash = '';
    } finally {
      setIsLoadingSingle(false);
    }
  };

  // Handle Hash Routing
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === '#/login-for-admin-only') {
        setSelectedNoteId(null);
        setSingleJournal(null);
      } else if (hash.startsWith('#/note/')) {
        const id = hash.replace('#/note/', '');
        setSelectedNoteId(id);
        fetchSingleJournal(id);
      } else {
        setSelectedNoteId(null);
        setSingleJournal(null);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();

    // Recover admin session
    const adminSession = localStorage.getItem('is_admin_active');
    if (adminSession === 'true') {
      setIsAdmin(true);
    }

    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const hasSeenPopup = sessionStorage.getItem('seenEncouragementPopup');
    if (!hasSeenPopup) {
      fetchRandomEncouragement();
      setShowPopup(true);
      sessionStorage.setItem('seenEncouragementPopup', 'true');
    }
    fetchJournals();
  }, [activeFilter, selectedNoteId]);

  // Song search handler
  const searchSongs = async (val: string) => {
    if (!val.trim()) {
      setSongResults([]);
      return;
    }
    setIsSearchingSongs(true);
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(val)}&media=music&limit=10`);
      const data = await res.json();
      if (data.results) {
        const tracks: SpotifyTrack[] = data.results.map((r: any) => ({
          id: r.trackId.toString(),
          title: r.trackName,
          artist: r.artistName,
          coverUrl: r.artworkUrl100.replace('100x100bb', '400x400bb'),
          previewUrl: r.previewUrl
        }));
        setSongResults(tracks);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearchingSongs(false);
    }
  };

  // Parse YouTube URL
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!youtubeUrl.trim()) {
        setYoutubeVideoId(null);
        return;
      }
      const vid = getYoutubeVideoId(youtubeUrl.trim());
      setYoutubeVideoId(vid);
    }, 500);
    return () => clearTimeout(timeout);
  }, [youtubeUrl]);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getClientIp = async (): Promise<string> => {
    try {
      const res = await fetch('https://api.ipify.org?format=json');
      const data = await res.json();
      return data.ip || 'unknown';
    } catch (err) {
      console.error(err);
      return 'unknown';
    }
  };

  // Submit story
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 30 seconds local rate limit
    const lastSubmit = localStorage.getItem('last_submit_timestamp');
    if (lastSubmit) {
      const diff = Date.now() - parseInt(lastSubmit, 10);
      if (diff < 30000) {
        const secsLeft = Math.ceil((30000 - diff) / 1000);
        showToast(`Batas Anti-Spam: Coba lagi ${secsLeft} detik lagi.`);
        return;
      }
    }

    let compiledText = '';
    let contentObj: any = {};

    if (selectedTpl === 'note') {
      if (!noteText.trim()) {
        showToast('Pesan tidak boleh kosong.');
        return;
      }
      compiledText = noteText;
      contentObj = { text: noteText };
    } else if (selectedTpl === 'apology') {
      if (!apologyTo.trim() || !apologyMsg.trim()) {
        showToast('Harap isi nama dan pesan maaf.');
        return;
      }
      const nameVal = apologyFrom.trim() || 'someone';
      compiledText = `<span style="font-size:0.85rem;color:var(--text-muted);display:block;margin-bottom:0.5rem;">hello <span>${apologyTo.trim()}</span>,</span><span style="font-size:0.85rem;color:var(--text-muted);">i'm sorry, </span><span>${apologyMsg.trim()}</span><span style="font-size:0.85rem;color:var(--text-muted);display:block;margin-top:1rem;">${nameVal}</span>`;
      contentObj = { to: apologyTo, message: apologyMsg, from: nameVal };
    } else if (selectedTpl === 'love') {
      if (!loveMsg.trim() || !loveFrom.trim()) {
        showToast('Harap isi pesan cinta dan nama pengirim.');
        return;
      }
      compiledText = `<span>${loveMsg.trim()}</span>.<br/><span style="font-size:0.85rem;color:var(--text-muted);margin-top:0.5rem;display:inline-block;">Love you, <span>${loveFrom.trim()}</span></span>`;
      contentObj = { message: loveMsg, from: loveFrom };
    } else if (selectedTpl === 'song') {
      if (!selectedTrack) {
        showToast('Harap cari dan pilih lagu.');
        return;
      }
      if (!songMsg.trim()) {
        showToast('Harap isi pesan tambahan.');
        return;
      }
      compiledText = songMsg.trim();
      contentObj = { 
        songTitle: selectedTrack.title, 
        songArtist: selectedTrack.artist, 
        songCoverUrl: selectedTrack.coverUrl,
        songPreviewUrl: selectedTrack.previewUrl,
        message: songMsg.trim() 
      };
    } else if (selectedTpl === 'youtube') {
      if (!youtubeUrl.trim() || !youtubeVideoId) {
        showToast('Harap masukkan link YouTube yang valid.');
        return;
      }
      if (!youtubeMsg.trim()) {
        showToast('Harap isi pesan tambahan.');
        return;
      }
      compiledText = youtubeMsg.trim();
      contentObj = {
        youtubeUrl: youtubeUrl.trim(),
        youtubeVideoId: youtubeVideoId,
        message: youtubeMsg.trim()
      };
    }

    if (!newEncouragement.trim()) {
      showToast('Kamu wajib membagikan 1 kata semangat untuk yang lain.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 30 seconds DB rate limit check
      const userIp = await getClientIp();
      if (userIp !== 'unknown') {
        const thirtySecAgo = new Date(Date.now() - 30000).toISOString();
        const { data: recentLogs, error: checkError } = await supabase
          .from('submissions_ratelimit')
          .select('created_at')
          .eq('ip', userIp)
          .gte('created_at', thirtySecAgo);

        if (checkError) console.error(checkError);
        if (recentLogs && recentLogs.length > 0) {
          showToast('IP kamu terdeteksi baru saja mengirim cerita. Batas: 30 detik.');
          setIsSubmitting(false);
          return;
        }
      }

      // Insert Journal
      const { data: insertedJournal, error: journalError } = await supabase
        .from('journals')
        .insert([
          {
            template_id: selectedTpl,
            content: contentObj,
            display_text: compiledText,
            bg_style: selectedMood
          }
        ])
        .select();

      if (journalError) throw journalError;

      // Insert Encouragement
      const { error: encouragementError } = await supabase
        .from('encouragements')
        .insert([{ text: newEncouragement.trim() }]);

      if (encouragementError) throw encouragementError;

      // Log ratelimit DB
      if (userIp !== 'unknown') {
        await supabase.from('submissions_ratelimit').insert([{ ip: userIp }]);
      }

      // Save submission locally
      localStorage.setItem('last_submit_timestamp', Date.now().toString());

      // Save note to history (expires in 7 days)
      if (insertedJournal && insertedJournal[0]) {
        const myNotes = JSON.parse(localStorage.getItem('my_submitted_notes') || '[]');
        myNotes.push({
          id: insertedJournal[0].id,
          expires_at: Date.now() + 7 * 24 * 3600 * 1000
        });
        localStorage.setItem('my_submitted_notes', JSON.stringify(myNotes));
      }

      showToast('Cerita dikirim secara anonim!');
      
      // Reset forms
      setNoteText('');
      setApologyTo('');
      setApologyMsg('');
      setApologyFrom('');
      setLoveMsg('');
      setLoveFrom('');
      setSelectedTrack(null);
      setSongSearchQuery('');
      setSongMsg('');
      setYoutubeUrl('');
      setYoutubeMsg('');
      setYoutubeVideoId(null);
      setNewEncouragement('');

      // Close write menu and go to note directory
      setActiveTab('feed');
      fetchJournals();
    } catch (err) {
      console.error(err);
      showToast('Gagal mengirim cerita.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Deletion by Admin via Secure RPC
  const handleDeletePost = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Hapus cerita ini secara permanen?')) return;
    try {
      const { error } = await supabase
        .rpc('delete_journal_by_admin', { post_id: id, admin_pass: 'admincerita' });

      if (error) throw error;
      showToast('Cerita berhasil dihapus.');
      if (selectedNoteId === id) {
        window.location.hash = '';
      } else {
        fetchJournals();
      }
    } catch (err) {
      console.error(err);
      showToast('Gagal menghapus cerita. Periksa RPC setup.');
    }
  };

  // Handle Admin Auth
  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPassword === 'admincerita') {
      setIsAdmin(true);
      localStorage.setItem('is_admin_active', 'true');
      showToast('Login admin sukses!');
      window.location.hash = '';
      setActiveTab('feed');
      fetchJournals();
    } else {
      showToast('Password admin salah.');
    }
  };

  const handleAdminLogout = () => {
    setIsAdmin(false);
    localStorage.removeItem('is_admin_active');
    showToast('Logout admin.');
  };

  // Real-time Preview Renderer helper
  const renderLivePreviewCard = () => {
    let previewContent = null;

    if (selectedTpl === 'note') {
      previewContent = (
        <div className="story-content" style={{ minHeight: '100px' }}>
          {noteText.trim() || 'Ketik ceritamu hari ini di sini...'}
        </div>
      );
    } else if (selectedTpl === 'apology') {
      const toName = apologyTo.trim() || 'recipient';
      const msg = apologyMsg.trim() || 'your message';
      const fromName = apologyFrom.trim() || 'your name';
      previewContent = (
        <div style={{ textAlign: 'left', minHeight: '120px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
              hello <span style={{ fontFamily: 'var(--font-handwriting)', fontSize: '1.25rem', color: 'var(--text-dark)' }}>{toName}</span>,
            </div>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              i'm sorry, <span style={{ fontFamily: 'var(--font-handwriting)', fontSize: '1.25rem', color: 'var(--text-dark)' }}>{msg}</span>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '1rem' }}>
            <span style={{ fontFamily: 'var(--font-handwriting)', fontSize: '1.1rem', color: 'var(--text-muted)' }}>{fromName}</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{getPreviewDate()}</span>
          </div>
        </div>
      );
    } else if (selectedTpl === 'love') {
      const msg = loveMsg.trim() || 'your love message';
      const fromName = loveFrom.trim() || 'your name';
      previewContent = (
        <div style={{ minHeight: '100px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div className="story-content" style={{ margin: 0 }}>
            {msg}
          </div>
          <div style={{ textAlign: 'right', fontFamily: 'var(--font-serif)', fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>
            Love you, <span style={{ fontFamily: 'var(--font-handwriting)', fontSize: '1.3rem', color: 'var(--text-dark)' }}>{fromName}</span>
          </div>
        </div>
      );
    } else if (selectedTpl === 'song') {
      const msg = songMsg.trim() || 'Ketik pesan tambahan di sini...';
      previewContent = (
        <div style={{ minHeight: '120px', display: 'flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left' }}>
          {selectedTrack && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1.5px solid #222', padding: '0.35rem 0.5rem', borderRadius: '8px', maxWidth: '320px', backgroundColor: '#faf9f6' }}>
              <img src={selectedTrack.coverUrl} alt="CD" style={{ width: '30px', height: '30px', borderRadius: '4px', border: '1px solid #222' }} />
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedTrack.title}</span>
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedTrack.artist}</span>
              </div>
            </div>
          )}
          <div className="story-content" style={{ fontSize: '1.25rem', marginTop: '0.25rem' }}>
            {msg}
          </div>
        </div>
      );
    } else if (selectedTpl === 'youtube') {
      const msg = youtubeMsg.trim() || 'Ketik pesan tambahan di sini...';
      previewContent = (
        <div style={{ minHeight: '100px', display: 'flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left' }}>
          {youtubeVideoId ? (
            <div style={{ borderRadius: '8px', overflow: 'hidden', maxWidth: '320px', border: '1.5px solid #222' }}>
              <iframe
                src={`https://www.youtube.com/embed/${youtubeVideoId}`}
                width="100%"
                height="180"
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title="YouTube Preview"
                style={{ display: 'block' }}
              ></iframe>
            </div>
          ) : (
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', border: '1px dashed var(--border-color)', padding: '0.35rem', borderRadius: '6px', textAlign: 'center', maxWidth: '320px' }}>
              Masukkan link YouTube...
            </div>
          )}
          <div className="story-content" style={{ fontSize: '1.25rem', marginTop: '0.25rem' }}>
            {msg}
          </div>
        </div>
      );
    }

    return (
      <div style={{ marginBottom: '1.5rem' }}>
        <div className="story-card" style={{ cursor: 'default' }}>
          {previewContent}
          <div className="story-footer" style={{ marginTop: '1rem' }}>
            <span className="mood-badge">{selectedMood}</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>sekarang</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {toastMessage && <div className="toast" style={{ backgroundColor: '#1a1a1a', color: '#fff', border: '1px solid #333' }}>{toastMessage}</div>}

      {/* Pop-up Pesan Semangat */}
      {showPopup && (
        <div className="modal-overlay" onClick={handleClosePopup}>
          <div className={`modal-content ${isExitingPopup ? 'paper-crumple-exit' : ''}`} onClick={e => e.stopPropagation()}>
            <button className="btn-outline" style={{ position: 'absolute', top: '16px', right: '16px', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }} onClick={handleClosePopup}>
              <X size={16} />
            </button>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem', color: 'var(--text-dark)' }}>
              <Sparkles size={28} />
            </div>
            
            <h2 style={{ fontFamily: 'var(--font-serif)', marginBottom: '1.5rem', fontSize: '1.5rem', fontWeight: 700 }}>
              Pesan Semangat Untukmu
            </h2>

            {isLoadingPopup ? (
              <div style={{ padding: '2rem 0' }}>
                <div className="loading-spinner"></div>
              </div>
            ) : (
              <div 
                style={{ 
                  fontFamily: 'var(--font-handwriting)', 
                  fontSize: '1.6rem', 
                  lineHeight: '1.5', 
                  marginBottom: '2rem',
                  color: 'var(--ink-color)'
                }}
              >
                "{popupText}"
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button className="btn btn-black" onClick={handleClosePopup}>
                Mulai Membaca
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header>
        <div className="nav-container">
          <div className="logo-text" onClick={() => { window.location.hash = ''; setActiveTab('feed'); fetchJournals(); }}>
            📖 ceritahariini
          </div>
          <div className="nav-links">
            {isAdmin && (
              <button 
                className="nav-link" 
                onClick={handleAdminLogout} 
                style={{ color: '#dc2626', fontWeight: 'bold' }}
              >
                Logout Admin
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main>
        {window.location.hash === '#/login-for-admin-only' ? (
          /* ADMIN LOGIN PAGE */
          <div className="paper-rise" style={{ maxWidth: '400px', margin: '2rem auto' }}>
            <div className="story-card" style={{ cursor: 'default', minHeight: 'auto' }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', marginBottom: '1rem', fontSize: '1.4rem' }}>Admin Area</h2>
              <form onSubmit={handleAdminLogin}>
                <div style={{ marginBottom: '1.5rem' }}>
                  <input
                    type="password"
                    className="text-input"
                    placeholder="Password Admin"
                    value={adminPassword}
                    onChange={e => setAdminPassword(e.target.value)}
                    required
                  />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-outline" onClick={() => { window.location.hash = ''; }}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-black">
                    Masuk
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : selectedNoteId ? (
          /* SINGLE NOTE DETAIL PAGE */
          <div className="paper-rise" style={{ maxWidth: '480px', margin: '0 auto' }}>
            <button 
              className="btn btn-outline" 
              onClick={() => { window.location.hash = ''; }}
              style={{ marginBottom: '1.5rem' }}
            >
              <ArrowLeft size={14} />
              Kembali
            </button>

            {isLoadingSingle ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
                <div className="loading-spinner" style={{ borderTopColor: 'var(--text-dark)' }}></div>
              </div>
            ) : singleJournal ? (
              <div className="story-card" style={{ minHeight: '260px', transform: 'none', cursor: 'default' }}>
                <div>
                  {/* Song widget if Song template */}
                  {singleJournal.template_id === 'song' && singleJournal.content.songTitle && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', border: '1.5px solid #222', padding: '0.35rem 0.5rem', borderRadius: '8px', maxWidth: '320px', backgroundColor: '#faf9f6' }}>
                      <img src={singleJournal.content.songCoverUrl} alt="CD" style={{ width: '30px', height: '30px', borderRadius: '4px', border: '1px solid #222' }} />
                      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{singleJournal.content.songTitle}</span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{singleJournal.content.songArtist}</span>
                      </div>
                      {singleJournal.content.songPreviewUrl && (
                        <AudioPlayer 
                          previewUrl={singleJournal.content.songPreviewUrl} 
                          coverUrl={singleJournal.content.songCoverUrl || ''} 
                        />
                      )}
                    </div>
                  )}

                  {/* Display text */}
                  <div 
                    className="story-content"
                    dangerouslySetInnerHTML={{ __html: singleJournal.display_text }}
                  />

                  {/* YouTube embed */}
                  {singleJournal.template_id === 'youtube' && singleJournal.content.youtubeVideoId && (
                    <div style={{ marginTop: '1rem', borderRadius: '12px', overflow: 'hidden', border: '2px solid #222', boxShadow: '4px 4px 0px rgba(0,0,0,0.08)' }}>
                      <iframe
                        src={`https://www.youtube.com/embed/${singleJournal.content.youtubeVideoId}`}
                        width="100%"
                        height="280"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        title="YouTube Player"
                        style={{ display: 'block' }}
                      ></iframe>
                    </div>
                  )}
                </div>

                <div className="story-footer" style={{ marginTop: '1.5rem' }}>
                  <span className="mood-badge">
                    {singleJournal.bg_style || 'biasa'}
                  </span>
                  <div className="story-meta">
                    <Clock size={12} />
                    <span>{getReadingTime(singleJournal.display_text)}</span>
                    <span>•</span>
                    <span>{getRelativeTime(singleJournal.created_at)}</span>
                    {isAdmin && (
                      <>
                        <span>•</span>
                        <button 
                          className="btn-outline" 
                          onClick={(e) => handleDeletePost(singleJournal.id, e)}
                          style={{ 
                            border: 'none', 
                            background: 'none', 
                            color: '#dc2626', 
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                            fontWeight: 'bold',
                            padding: 0
                          }}
                        >
                          Hapus Cerita
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p>Cerita tidak ditemukan.</p>
            )}
          </div>
        ) : activeTab === 'write' ? (
          /* Write Section with paper rise animation */
          <section className="write-section paper-rise">
            <div className="write-title" style={{ marginBottom: '1.5rem' }}>Ada cerita apa hari ini?</div>
            
            {/* Live Preview Card */}
            {renderLivePreviewCard()}

            {/* Template Selector Pills */}
            <div style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {TEMPLATES.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    className={`mood-tag-btn ${selectedTpl === t.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedTpl(t.id);
                      setSelectedTrack(null);
                    }}
                    style={{ borderRadius: '8px' }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              
              {/* Note Template Fields */}
              {selectedTpl === 'note' && (
                <div className="editor-container">
                  <textarea
                    className="editor-textarea"
                    placeholder="Ketik ceritamu hari ini di sini..."
                    value={noteText}
                    onChange={e => setNoteText(e.target.value.slice(0, 500))}
                    maxLength={500}
                    required
                  />
                  <div className="word-counter">{noteText.length}/500</div>
                </div>
              )}

              {/* Apology Template Fields */}
              {selectedTpl === 'apology' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Recipient's name"
                      value={apologyTo}
                      onChange={e => setApologyTo(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <textarea
                      className="editor-textarea"
                      placeholder="Your apology message, max 140 characters"
                      value={apologyMsg}
                      onChange={e => setApologyMsg(e.target.value.slice(0, 140))}
                      maxLength={140}
                      style={{ minHeight: '100px' }}
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Your name"
                      value={apologyFrom}
                      onChange={e => setApologyFrom(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Love Template Fields */}
              {selectedTpl === 'love' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div>
                    <textarea
                      className="editor-textarea"
                      placeholder="Your message"
                      value={loveMsg}
                      onChange={e => setLoveMsg(e.target.value.slice(0, 400))}
                      maxLength={400}
                      style={{ minHeight: '120px' }}
                      required
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Love you, (name)"
                      value={loveFrom}
                      onChange={e => setLoveFrom(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              {/* Song Template Fields (with Autocomplete Search dropdown) */}
              {selectedTpl === 'song' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div style={{ position: 'relative' }} ref={dropdownRef}>
                    <div style={{ display: 'flex', gap: '0.5rem', position: 'relative' }}>
                      <input
                        type="text"
                        className="text-input"
                        placeholder="Ketik judul lagu..."
                        value={songSearchQuery}
                        onChange={e => {
                          setSongSearchQuery(e.target.value);
                          searchSongs(e.target.value);
                          setShowDropdown(true);
                        }}
                        onFocus={() => setShowDropdown(true)}
                        style={{ paddingRight: '2.5rem' }}
                      />
                      <Search size={16} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    </div>

                    {/* Autocomplete Dropdown */}
                    {showDropdown && (songResults.length > 0 || isSearchingSongs) && (
                      <div className="song-search-results">
                        {isSearchingSongs ? (
                          <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            Mencari lagu...
                          </div>
                        ) : (
                          songResults.map(track => (
                            <div
                              key={track.id}
                              className="song-result-item"
                              onClick={() => {
                                setSelectedTrack(track);
                                setSongSearchQuery(`${track.title} - ${track.artist}`);
                                setShowDropdown(false);
                              }}
                            >
                              <img src={track.coverUrl} alt="Cover" className="song-result-img" />
                              <div className="song-result-info">
                                <span className="song-result-title">{track.title}</span>
                                <span className="song-result-artist">{track.artist}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Selected Track info */}
                  {selectedTrack && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1.5px solid #222', borderRadius: '8px', padding: '0.35rem 0.5rem', backgroundColor: '#f5f5f3', maxWidth: '320px' }}>
                      <img src={selectedTrack.coverUrl} alt="CD" style={{ width: '30px', height: '30px', borderRadius: '4px', border: '1px solid #222' }} />
                      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedTrack.title}</span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedTrack.artist}</span>
                      </div>
                      {selectedTrack.previewUrl && (
                        <AudioPlayer previewUrl={selectedTrack.previewUrl} coverUrl={selectedTrack.coverUrl} />
                      )}
                    </div>
                  )}

                  <div>
                    <textarea
                      className="editor-textarea"
                      placeholder="Pesan tambahan..."
                      value={songMsg}
                      onChange={e => setSongMsg(e.target.value.slice(0, 350))}
                      maxLength={350}
                      style={{ minHeight: '100px' }}
                      required
                    />
                  </div>
                </div>
              )}

              {/* YouTube Template Fields */}
              {selectedTpl === 'youtube' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Link YouTube (youtube.com, youtu.be)"
                      value={youtubeUrl}
                      onChange={e => setYoutubeUrl(e.target.value)}
                      required
                    />
                    {youtubeVideoId && (
                      <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '0.25rem' }}>✓ Video YouTube Terdeteksi</div>
                    )}
                  </div>
                  <div>
                    <textarea
                      className="editor-textarea"
                      placeholder="Pesan tambahan..."
                      value={youtubeMsg}
                      onChange={e => setYoutubeMsg(e.target.value.slice(0, 350))}
                      maxLength={350}
                      style={{ minHeight: '100px' }}
                      required
                    />
                  </div>
                </div>
              )}

              {/* Mood selector */}
              <div className="mood-label">Bagaimana perasaanmu sekarang?</div>
              <div className="mood-selector">
                {MOODS.map(mood => (
                  <button
                    key={mood}
                    type="button"
                    className={`mood-tag-btn ${selectedMood === mood ? 'active' : ''}`}
                    onClick={() => setSelectedMood(mood)}
                  >
                    {mood}
                  </button>
                ))}
              </div>

              {/* Mandatory encouragement - Sticky Note Style */}
              <div className="sticky-note-wrapper">
                <div className="sticky-note">
                  <div className="sticky-note-pin"></div>
                  <label className="sticky-note-label">
                    ✨ Bagi 1 kalimat penyemangat
                  </label>
                  <input
                    type="text"
                    className="sticky-note-input"
                    placeholder="Ketik kata penyemangat..."
                    value={newEncouragement}
                    onChange={e => setNewEncouragement(e.target.value)}
                    maxLength={150}
                    required
                  />
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-outline" onClick={() => setActiveTab('feed')}>
                  Batal
                </button>
                <button type="submit" className="btn btn-black" disabled={isSubmitting}>
                  <Send size={14} />
                  {isSubmitting ? 'Mengirim...' : 'Kirim Cerita'}
                </button>
              </div>
            </form>
          </section>
        ) : (
          /* Feed Section */
          <div>
            {/* Folder Tabs */}
            <div className="folder-tabs">
              <button 
                className={`folder-tab ${activeFilter === 'hari-ini' ? 'active' : ''}`}
                onClick={() => setActiveFilter('hari-ini')}
              >
                cerita hari ini
              </button>
              <button 
                className={`folder-tab ${activeFilter === 'selamanya' ? 'active' : ''}`}
                onClick={() => setActiveFilter('selamanya')}
              >
                selamanya
              </button>
              <button 
                className={`folder-tab ${activeFilter === 'cerita-saya' ? 'active' : ''}`}
                onClick={() => setActiveFilter('cerita-saya')}
              >
                cerita saya
              </button>
            </div>

            {/* Search Bar */}
            <div className="feed-search-bar" style={{ marginBottom: '1.5rem', position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                className="text-input"
                placeholder="Cari cerita..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '2.5rem', width: '100%', boxSizing: 'border-box' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Scribble Heading Underline */}
            <div className="scribble-container" style={{ marginBottom: '2rem' }}>
              <h2 className="stories-section-title" style={{ margin: 0, display: 'inline-block' }}>
                {activeFilter === 'cerita-saya' ? 'Cerita Milik Saya (7 Hari Terakhir)' : 'Cerita Dari Orang Lain'}
              </h2>
              <svg className="scribble-svg" viewBox="0 0 100 10" preserveAspectRatio="none" style={{ height: '8px', bottom: '-4px', top: 'auto' }}>
                <path className="scribble-path" d="M0,5 Q50,0 100,5 T200,5" />
              </svg>
            </div>

            {(() => {
              const filteredJournals = searchQuery.trim()
                ? journals.filter(j => {
                    const q = searchQuery.toLowerCase();
                    const textMatch = j.display_text?.toLowerCase().includes(q);
                    const songMatch = j.content?.songTitle?.toLowerCase().includes(q) || j.content?.songArtist?.toLowerCase().includes(q);
                    const moodMatch = j.bg_style?.toLowerCase().includes(q);
                    const msgMatch = j.content?.message?.toLowerCase().includes(q) || j.content?.text?.toLowerCase().includes(q);
                    return textMatch || songMatch || moodMatch || msgMatch;
                  })
                : journals;
              
              return isLoadingFeed ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem 0' }}>
                  <div className="loading-spinner" style={{ borderTopColor: 'var(--text-dark)' }}></div>
                </div>
              ) : filteredJournals.length === 0 ? (
                <div className="story-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '200px' }}>
                  <p style={{ fontFamily: 'var(--font-serif)', color: 'var(--text-muted)' }}>
                    {searchQuery.trim()
                      ? `Tidak ada cerita yang cocok dengan "${searchQuery}".`
                      : activeFilter === 'cerita-saya' 
                        ? 'Belum ada cerita yang kamu tulis dari perangkat ini.' 
                        : 'Belum ada cerita hari ini.'}
                  </p>
                  {!searchQuery.trim() && (
                    <button className="btn btn-black" style={{ marginTop: '1rem' }} onClick={() => setActiveTab('write')}>
                      Tulis Jurnal Hari Ini
                    </button>
                  )}
                </div>
              ) : (
                <div className="stories-grid">
                {filteredJournals.map((item, index) => (
                  <div 
                    key={item.id} 
                    className="story-card paper-rise" 
                    style={{ animationDelay: `${index * 80}ms`, cursor: 'pointer' }}
                    onClick={() => { window.location.hash = `#/note/${item.id}`; }}
                  >
                    <div>
                      {/* Small compact audio widget inside feed card (no label) */}
                      {item.template_id === 'song' && item.content.songTitle && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', border: '1.5px solid #222', padding: '0.35rem 0.5rem', borderRadius: '8px', maxWidth: '320px', backgroundColor: '#faf9f6' }} onClick={e => e.stopPropagation()}>
                          <img src={item.content.songCoverUrl} alt="CD" style={{ width: '30px', height: '30px', borderRadius: '4px', border: '1px solid #222' }} />
                          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, textAlign: 'left' }}>
                            <span style={{ fontSize: '0.75rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.content.songTitle}</span>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.content.songArtist}</span>
                          </div>
                          {item.content.songPreviewUrl && (
                            <AudioPlayer 
                              previewUrl={item.content.songPreviewUrl} 
                              coverUrl={item.content.songCoverUrl || ''} 
                            />
                          )}
                        </div>
                      )}

                      {/* YouTube thumbnail in feed */}
                      {item.template_id === 'youtube' && item.content.youtubeVideoId && (
                        <div className="youtube-embed-wrapper" style={{ marginBottom: '0.5rem', maxWidth: '320px' }} onClick={e => e.stopPropagation()}>
                          <img 
                            src={`https://img.youtube.com/vi/${item.content.youtubeVideoId}/mqdefault.jpg`}
                            alt="YouTube"
                            style={{ width: '100%', display: 'block' }}
                          />
                        </div>
                      )}

                      <div 
                        className="story-content"
                        dangerouslySetInnerHTML={{ __html: item.display_text }}
                      />
                    </div>

                    <div className="story-footer">
                      <span className="mood-badge">
                        {item.bg_style || 'biasa'}
                      </span>
                      <div className="story-meta">
                        <Clock size={12} />
                        <span>{getReadingTime(item.display_text)}</span>
                        <span>•</span>
                        <span>{getRelativeTime(item.created_at)}</span>
                        {isAdmin && (
                          <>
                            <span>•</span>
                            <button 
                              onClick={(e) => handleDeletePost(item.id, e)}
                              style={{ 
                                border: 'none', 
                                background: 'none', 
                                color: '#dc2626', 
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: 'bold',
                                padding: 0
                              }}
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
            })()}
          </div>
        )}
      </main>

      {/* Fixed Footer Navigation */}
      <footer className="app-footer">
        <button 
          className={`footer-nav-btn ${activeTab === 'feed' && !selectedNoteId ? 'active' : ''}`}
          onClick={() => { window.location.hash = ''; setActiveTab('feed'); fetchJournals(); }}
        >
          <img src={noteSvg} alt="" className="footer-nav-icon" />
          <span className="footer-nav-label">Jelajahi</span>
        </button>
        <button 
          className={`footer-nav-btn ${activeTab === 'write' ? 'active' : ''}`}
          onClick={() => { window.location.hash = ''; setActiveTab('write'); }}
        >
          <img src={pencilSvg} alt="" className="footer-nav-icon" />
          <span className="footer-nav-label">Tulis</span>
        </button>
      </footer>
    </>
  );
}

export default App;
