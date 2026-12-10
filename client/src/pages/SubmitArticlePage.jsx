import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, FileText, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { countWords } from '../utils/editorialHelpers.js';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MIN_CHARS = 50;
const MAX_CHARS = 50000;

export default function SubmitArticlePage() {
  const { submitArticlePreview } = useNewsroom();
  const navigate = useNavigate();

  const [inputMode, setInputMode] = useState('paste');
  const [title, setTitle] = useState('');
  const [bylineAuthor, setBylineAuthor] = useState('');
  const [sectionBeat, setSectionBeat] = useState('General');
  const [targetPublishDate, setTargetPublishDate] = useState('2026-12-06');
  const [rawText, setRawText] = useState('');
  const [originalFilename, setOriginalFilename] = useState(null);
  const [fileObject, setFileObject] = useState(null);
  const [fileError, setFileError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [errors, setErrors] = useState({});

  const charCount = rawText.length;
  const wordCount = countWords(rawText);

  const handleFileUpload = async (event) => {
    setFileError('');
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.txt') && file.type !== 'text/plain') {
      setFileError('Only plain-text .txt files are accepted.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setFileError('File exceeds maximum allowed size of 2 MB.');
      return;
    }

    try {
      const content = await file.text();
      if (content.includes('\uFFFD') || content.includes('\u0000')) {
        setFileError('File does not appear to be valid UTF-8 plain text.');
        return;
      }
      setRawText(content);
      setOriginalFilename(file.name);
      setFileObject(file);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.txt$/i, '').replace(/[_-]+/g, ' '));
      }
    } catch {
      setFileError('Unable to read the selected .txt file.');
    }
  };

  const validate = () => {
    const next = {};
    if (title.trim().length < 5 || title.trim().length > 240) {
      next.title = 'Title must be between 5 and 240 characters.';
    }
    if (bylineAuthor.trim().length < 2) {
      next.bylineAuthor = 'Author name is required (at least 2 characters).';
    }
    if (rawText.trim().length < MIN_CHARS) {
      next.rawText = `Article content must be at least ${MIN_CHARS} characters.`;
    } else if (rawText.length > MAX_CHARS) {
      next.rawText = `Article content cannot exceed ${MAX_CHARS.toLocaleString()} characters.`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;

    try {
      const created = await submitArticlePreview({
        title,
        byline_author: bylineAuthor,
        section_beat: sectionBeat,
        target_publish_date: targetPublishDate,
        submission_method: inputMode === 'txt_upload' && originalFilename ? 'txt_upload' : 'paste',
        original_filename: inputMode === 'txt_upload' ? originalFilename : null,
        raw_text: rawText,
        fileObject,
      });

      navigate(`/articles/${created.id}`);
    } catch (err) {
      setSubmitError(
        err.response?.data?.error?.message || err.message || 'Failed to submit article.'
      );
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Submit Draft Article</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Paste draft prose or upload a UTF-8 <code className="font-mono-data">.txt</code> file to prepare for claim extraction.
        </p>
      </div>

      <MockDataNotice
        title="Preview Submission Mode"
        description="Submitting here saves the draft to in-memory React preview state so you can inspect the full workflow. Database persistence via Supabase will be enabled in the backend integration phase."
      />

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Metadata Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="article-title" className="block text-xs font-semibold mb-1.5">
              Article Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="article-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Central Bank Announces Q4 Liquidity Measures"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
            />
            {errors.title && (
              <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" /> {errors.title}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="author-name" className="block text-xs font-semibold mb-1.5">
              Author Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="author-name"
              type="text"
              value={bylineAuthor}
              onChange={(e) => setBylineAuthor(e.target.value)}
              placeholder="Reporter full name"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
            />
            {errors.bylineAuthor && (
              <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" /> {errors.bylineAuthor}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="section-beat" className="block text-xs font-semibold mb-1.5">
                Section / Beat
              </label>
              <select
                id="section-beat"
                value={sectionBeat}
                onChange={(e) => setSectionBeat(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="General">General</option>
                <option value="Politics">Politics</option>
                <option value="Business">Business</option>
                <option value="Urban Infrastructure">Urban Infrastructure</option>
                <option value="Public Health">Public Health</option>
                <option value="Energy & Climate">Energy & Climate</option>
                <option value="Civic Governance">Civic Governance</option>
              </select>
            </div>
            <div>
              <label htmlFor="target-date" className="block text-xs font-semibold mb-1.5">
                Target Publish Date
              </label>
              <input
                id="target-date"
                type="date"
                value={targetPublishDate}
                onChange={(e) => setTargetPublishDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Input Mode Tabs */}
        <div>
          <div className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                inputMode === 'paste'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Paste Article Text</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('txt_upload')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                inputMode === 'txt_upload'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload .TXT File</span>
            </button>
          </div>

          {inputMode === 'txt_upload' && (
            <div className="mb-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center dark:border-slate-700 dark:bg-slate-800/50">
              <Upload className="mx-auto h-6 w-6 text-blue-600 dark:text-blue-400" />
              <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                Select a UTF-8 <code className="font-mono-data">.txt</code> file (max 2 MB)
              </p>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                <span>Choose .txt file</span>
                <input
                  type="file"
                  accept=".txt,text/plain"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              {originalFilename && !fileError && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Loaded {originalFilename}
                </p>
              )}
              {fileError && (
                <p className="mt-2 flex items-center justify-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5" /> {fileError}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="article-content" className="text-xs font-semibold">
              Article Content Editor <span className="text-rose-500">*</span>
            </label>
            <span className="font-mono-data text-[11px] text-slate-500 dark:text-slate-400">
              {wordCount} words · {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
            </span>
          </div>

          <textarea
            id="article-content"
            rows={10}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste the full draft news article here (minimum 50 characters)..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-serif-editorial text-base leading-relaxed focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
          />
          {errors.rawText && (
            <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5" /> {errors.rawText}
            </p>
          )}
        </div>

        {submitError && (
          <p className="flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-3.5 w-3.5" /> {submitError}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigate('/articles')}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            Submit Draft for Review
          </button>
        </div>
      </form>
    </div>
  );
}
