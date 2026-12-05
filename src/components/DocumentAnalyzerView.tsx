import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { ProjectState } from '../types';
import { authFetch } from '../utils/authSession';
import { downloadTextFile } from '../utils/format';

interface ExtractedRow {
  category: string;
  itemCode: string;
  specification: string;
  quantityOrValue: string;
  notes: string;
}

interface DocumentAnalysisResult {
  documentTitle: string;
  documentType: string;
  executiveSummary: string;
  keyPoints: string[];
  extractedRows: ExtractedRow[];
  risksAndActions: string[];
  suggestedQuestions: string[];
}

interface QaMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface DocumentAnalyzerViewProps {
  state: ProjectState;
}

const ACCEPTED_EXT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function resolveMimeType(file: File): string | null {
  const lower = file.name.toLowerCase();
  for (const [ext, mime] of Object.entries(ACCEPTED_EXT_MIME)) {
    if (lower.endsWith(ext)) return mime;
  }
  if (Object.values(ACCEPTED_EXT_MIME).includes(file.type)) {
    return file.type;
  }
  return null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp từ thiết bị.'));
    reader.readAsDataURL(file);
  });
}

export const DocumentAnalyzerView: React.FC<DocumentAnalyzerViewProps> = () => {
  const [activeFile, setActiveFile] = useState<{
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    fileBase64?: string;
    useBundledPxcPdf?: boolean;
  } | null>(null);
  const [analysis, setAnalysis] = useState<DocumentAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'summary' | 'table' | 'qa'>('summary');
  const [dragOver, setDragOver] = useState(false);

  // Q&A grounded in document
  const [qaHistory, setQaHistory] = useState<QaMessage[]>([]);
  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runAnalysis = async (payload: {
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    fileBase64?: string;
    useBundledPxcPdf?: boolean;
  }) => {
    setActiveFile(payload);
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    setQaHistory([]);

    try {
      const res = await authFetch('/api/ai/analyze-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'analyze',
          fileName: payload.fileName,
          mimeType: payload.mimeType,
          fileBase64: payload.fileBase64,
          useBundledPxcPdf: payload.useBundledPxcPdf,
        }),
      });
      const json = (await res.json()) as {
        analysis?: DocumentAnalysisResult;
        error?: string;
      };
      if (!res.ok || !json.analysis) {
        throw new Error(json.error || 'Không thể phân tích tài liệu.');
      }
      setAnalysis(json.analysis);
      setSubTab('summary');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi phân tích tài liệu.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSelectedFile = async (file: File) => {
    const mimeType = resolveMimeType(file);
    if (!mimeType) {
      setError('Chỉ hỗ trợ định dạng PDF (.pdf), Word (.docx), Excel (.xlsx) và PowerPoint (.pptx).');
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      setError('Dung lượng tệp vượt quá giới hạn 32MB.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      const sizeKb = file.size / 1024;
      const sizeLabel =
        sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${Math.round(sizeKb)} KB`;
      await runAnalysis({
        fileName: file.name,
        mimeType,
        sizeLabel,
        fileBase64: base64,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi đọc tệp tải lên.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleAnalyzeBundledPxc = () => {
    void runAnalysis({
      fileName: '1._Phoenix_Contact_RnD.pdf (37 trang)',
      mimeType: 'application/pdf',
      sizeLabel: 'Hồ sơ gốc PXC',
      useBundledPxcPdf: true,
    });
  };

  const handleAskQuestion = async (qText?: string) => {
    const question = (qText ?? questionInput).trim();
    if (!question || !activeFile || asking) return;
    setError(null);
    setAsking(true);
    setSubTab('qa');
    if (!qText) setQuestionInput('');

    const nextHistory: QaMessage[] = [...qaHistory, { role: 'user', text: question }];
    setQaHistory(nextHistory);

    try {
      const res = await authFetch('/api/ai/analyze-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'qa',
          fileName: activeFile.fileName,
          mimeType: activeFile.mimeType,
          fileBase64: activeFile.fileBase64,
          useBundledPxcPdf: activeFile.useBundledPxcPdf,
          question,
          history: qaHistory,
        }),
      });
      const json = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !json.answer) {
        throw new Error(json.error || 'Không trả lời được câu hỏi từ tài liệu.');
      }
      setQaHistory([...nextHistory, { role: 'assistant', text: json.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi truy vấn tài liệu.');
    } finally {
      setAsking(false);
    }
  };

  const handleExportCsv = () => {
    if (!analysis || analysis.extractedRows.length === 0) return;
    const escape = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const header = ['Nhóm/Khu vực', 'Mã hiệu', 'Quy cách / Thông số', 'Số lượng / Giá trị', 'Ghi chú'];
    const lines = [
      header.map(escape).join(','),
      ...analysis.extractedRows.map((r) =>
        [r.category, r.itemCode, r.specification, r.quantityOrValue, r.notes]
          .map(escape)
          .join(',')
      ),
    ];
    downloadTextFile(
      `${activeFile?.fileName.replace(/\.[^.]+$/, '') || 'pxc_extracted'}.csv`,
      '\uFEFF' + lines.join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Upload Dropzone */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
          <div className="flex items-start gap-2.5 sm:items-center">
            <FileSearch className="mt-0.5 h-4 w-4 shrink-0 text-[#0098A1] sm:mt-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Phân tích Hồ sơ Kỹ thuật, BOQ &amp; Tài liệu Công trường (PDF · Word · Excel · PowerPoint)
              </h2>
              <p className="text-xs text-slate-500">
                Tải lên bản vẽ PDF, thuyết minh biện pháp (.docx), bảng khối lượng (.xlsx) hoặc slide báo cáo (.pptx) để tóm tắt, trích xuất bảng thông số và hỏi đáp trực tiếp trên nội dung tệp
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={analyzing}
            onClick={handleAnalyzeBundledPxc}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-3 text-xs font-semibold text-[#006B72] hover:bg-[#d7f0f2] disabled:opacity-60 sm:h-8 sm:w-auto"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            Phân tích Bộ Hồ sơ PXC 37 trang (PDF gốc)
          </button>
        </div>

        <div className="p-3.5 sm:p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleSelectedFile(file);
            }}
            className={`flex flex-col items-center justify-center border border-dashed px-4 py-6 text-center transition-colors sm:px-6 sm:py-8 ${
              dragOver
                ? 'border-[#0098A1] bg-[#E6F6F7]/50'
                : 'border-slate-300 bg-slate-50/70'
            }`}
          >
            <Upload className="h-6 w-6 text-[#0098A1]" />
            <p className="mt-2 text-xs font-semibold text-slate-800">
              Kéo thả tài liệu dự án vào đây hoặc chọn tệp từ máy tính / điện thoại
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              Định dạng hỗ trợ: .PDF · .DOCX (Word) · .XLSX (Excel) · .PPTX (PowerPoint) · Tối đa 32MB
            </p>
            <div className="mt-4 flex w-full flex-col items-center justify-center gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
              <button
                type="button"
                disabled={analyzing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-60 sm:h-8 sm:w-auto"
              >
                <FileText className="h-3.5 w-3.5" />
                Chọn tệp tài liệu để phân tích
              </button>
              {activeFile && !analyzing && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFile(null);
                    setAnalysis(null);
                    setQaHistory([]);
                    setError(null);
                  }}
                  className="inline-flex h-10 w-full items-center justify-center gap-1 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:h-8 sm:w-auto"
                >
                  <X className="h-3.5 w-3.5" />
                  Đóng tài liệu hiện tại
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </section>

      {/* Loading State */}
      {analyzing && activeFile && (
        <section className="flex flex-col items-center justify-center border border-slate-200 bg-white py-14 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#0098A1]" />
          <p className="mt-3 text-sm font-semibold text-slate-900">
            Đang đọc và trích xuất dữ liệu từ {activeFile.fileName}...
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Hệ thống đang tổng hợp các điểm trọng tâm, bảng thông số kỹ thuật và các rủi ro cần lưu ý ngoài công trường
          </p>
        </section>
      )}

      {/* Analysis Result Workspace */}
      {!analyzing && analysis && activeFile && (
        <section className="border border-slate-200 bg-white">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:px-5 lg:flex-row lg:flex-wrap lg:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                <span className="font-semibold text-[#007780]">{analysis.documentType}</span>
                <span>·</span>
                <span className="truncate">{activeFile.fileName}</span>
                <span>·</span>
                <span>{activeFile.sizeLabel}</span>
              </div>
              <h3 className="mt-0.5 text-sm font-semibold text-slate-900 sm:text-base">
                {analysis.documentTitle}
              </h3>
            </div>

            <div className="grid w-full grid-cols-3 border border-slate-200 bg-slate-50 p-0.5 text-xs sm:flex sm:w-auto">
              <button
                type="button"
                onClick={() => setSubTab('summary')}
                className={`flex min-h-[40px] items-center justify-center gap-1 px-2 py-1.5 font-medium sm:min-h-0 sm:gap-1.5 sm:px-3 ${
                  subTab === 'summary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
                <span className="sm:hidden">Tóm tắt</span>
                <span className="hidden sm:inline">Tóm tắt &amp; Rủi ro</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('table')}
                className={`flex min-h-[40px] items-center justify-center gap-1 px-2 py-1.5 font-medium sm:min-h-0 sm:gap-1.5 sm:px-3 ${
                  subTab === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Table2 className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
                <span className="sm:hidden">Bảng ({analysis.extractedRows.length})</span>
                <span className="hidden sm:inline">Bảng trích xuất ({analysis.extractedRows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('qa')}
                className={`flex min-h-[40px] items-center justify-center gap-1 px-2 py-1.5 font-medium sm:min-h-0 sm:gap-1.5 sm:px-3 ${
                  subTab === 'qa' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
                <span className="sm:hidden">Hỏi ({qaHistory.filter((m) => m.role === 'user').length})</span>
                <span className="hidden sm:inline">Hỏi đáp tài liệu ({qaHistory.filter((m) => m.role === 'user').length})</span>
              </button>
            </div>
          </div>

          <div className="p-3.5 sm:p-5">
            {subTab === 'summary' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-7">
                  <div className="border border-slate-200 bg-slate-50/70 p-4">
                    <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Tóm tắt điều hành
                    </h4>
                    <p className="mt-2 text-xs leading-relaxed text-slate-800 whitespace-pre-line">
                      {analysis.executiveSummary}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Các điểm kỹ thuật / thi công trọng yếu
                    </h4>
                    <ul className="mt-2.5 divide-y divide-slate-100 border border-slate-200">
                      {analysis.keyPoints.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-3 px-4 py-2.5 text-xs text-slate-800">
                          <span className="mt-0.5 font-mono text-[11px] font-bold text-[#007780]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="leading-relaxed">{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-5 lg:col-span-5">
                  <div className="border border-amber-200 bg-amber-50/50 p-4">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber-800 uppercase">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Lưu ý kiểm tra / Hành động đề xuất
                    </h4>
                    <ul className="mt-2.5 space-y-2 text-xs text-slate-800">
                      {analysis.risksAndActions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="font-mono font-bold text-amber-700">·</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {analysis.suggestedQuestions.length > 0 && (
                    <div className="border border-slate-200 bg-white p-4">
                      <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Câu hỏi gợi ý khai thác nhanh tài liệu
                      </h4>
                      <div className="mt-2.5 space-y-1.5">
                        {analysis.suggestedQuestions.map((q, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void handleAskQuestion(q)}
                            className="block w-full border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 hover:border-[#0098A1] hover:bg-[#E6F6F7]/40"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {subTab === 'table' && (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600">
                    Tổng cộng <strong className="font-mono text-slate-900">{analysis.extractedRows.length}</strong> dòng dữ liệu kỹ thuật / khối lượng được trích xuất
                  </span>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={analysis.extractedRows.length === 0}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:h-8 sm:w-auto"
                  >
                    <Download className="h-3.5 w-3.5 text-[#0098A1]" />
                    Xuất bảng CSV (Excel)
                  </button>
                </div>

                {analysis.extractedRows.length === 0 ? (
                  <div className="border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
                    Tài liệu không chứa bảng thông số dạng hàng cột rõ ràng. Bạn có thể chuyển sang tab Hỏi đáp tài liệu để truy vấn chi tiết.
                  </div>
                ) : (
                  <>
                    {/* Mobile Extracted Row Cards */}
                    <div className="space-y-2.5 md:hidden">
                      {analysis.extractedRows.map((row, idx) => (
                        <div key={`m-${idx}`} className="border border-slate-200 bg-white p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-500">{row.category}</span>
                            <span className="font-mono font-semibold text-[#007780]">
                              {row.itemCode || '—'}
                            </span>
                          </div>
                          <div className="mt-1 font-medium text-slate-900">{row.specification}</div>
                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                            <span className="font-mono font-semibold text-slate-900">
                              {row.quantityOrValue || '—'}
                            </span>
                            <span className="text-slate-500">{row.notes || '—'}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden overflow-x-auto border border-slate-200 md:block">
                      <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                            <th className="px-3.5 py-2.5">Nhóm / Khu vực</th>
                            <th className="px-3.5 py-2.5">Mã hiệu</th>
                            <th className="px-3.5 py-2.5">Quy cách / Nội dung kỹ thuật</th>
                            <th className="px-3.5 py-2.5">Thông số / Giá trị</th>
                            <th className="px-3.5 py-2.5">Ghi chú</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analysis.extractedRows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70">
                              <td className="px-3.5 py-2 font-medium text-slate-800">{row.category}</td>
                              <td className="px-3.5 py-2 font-mono font-semibold text-[#007780]">
                                {row.itemCode || '—'}
                              </td>
                              <td className="px-3.5 py-2 text-slate-700">{row.specification}</td>
                              <td className="px-3.5 py-2 font-mono text-slate-900">
                                {row.quantityOrValue || '—'}
                              </td>
                              <td className="px-3.5 py-2 text-slate-500">{row.notes || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {subTab === 'qa' && (
              <div className="space-y-4">
                {analysis.suggestedQuestions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {analysis.suggestedQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={asking}
                        onClick={() => void handleAskQuestion(q)}
                        className="border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700 hover:border-[#0098A1] hover:bg-[#E6F6F7]/40 disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}

                <div className="max-h-[420px] space-y-3 overflow-y-auto border border-slate-200 bg-slate-50/50 p-4">
                  {qaHistory.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Đặt câu hỏi bất kỳ dựa trên nội dung của <strong>{activeFile.fileName}</strong> (ví dụ: cao độ trần, mã vật tư, điều kiện nghiệm thu, các khu vực bị ảnh hưởng...).
                    </p>
                  ) : (
                    qaHistory.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`p-3 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'ml-auto max-w-2xl border border-[#0098A1]/40 bg-[#E6F6F7]/60 text-slate-900'
                            : 'mr-auto max-w-3xl border border-slate-200 bg-white text-slate-800 whitespace-pre-line'
                        }`}
                      >
                        <div className="mb-1 font-mono text-[10px] font-semibold text-slate-500 uppercase">
                          {msg.role === 'user' ? 'Kỹ sư công trường' : 'Phân tích từ tài liệu'}
                        </div>
                        {msg.text}
                      </div>
                    ))
                  )}
                  {asking && (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0098A1]" />
                      Đang tra cứu thông tin trong tài liệu...
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskQuestion();
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder={`Hỏi chi tiết trong ${activeFile.fileName}...`}
                    className="h-10 flex-1 border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0098A1] focus:outline-none sm:h-9"
                  />
                  <button
                    type="submit"
                    disabled={asking || !questionInput.trim()}
                    className="inline-flex h-10 items-center justify-center gap-1.5 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-60 sm:h-9"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Hỏi tài liệu
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
