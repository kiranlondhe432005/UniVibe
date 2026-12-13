import { useState, useRef, useEffect, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { resolveExactPdfUrl } from '../utils/pdfStorage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

const LEGACY_PDF_WIDTH = 900;
const LEGACY_PDF_HEIGHT = 1100;
const LEGACY_SHEET_WIDTH = 760;
const LEGACY_SHEET_HEIGHT = 1020;

function drawAnnotationsOnCanvas(canvas, itemsToDraw, legacyW = LEGACY_PDF_WIDTH, legacyH = LEGACY_PDF_HEIGHT) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = canvas._uvDpr || 1;
  const cssW = canvas.width / dpr;
  const cssH = canvas.height / dpr;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  itemsToDraw.forEach((ann) => {
    const isNorm = Boolean(ann.normalized);
    const sx = isNorm ? cssW : cssW / legacyW;
    const sy = isNorm ? cssH : cssH / legacyH;

    const x = (Number(ann.x) || 0) * sx;
    const y = (Number(ann.y) || 0) * sy;
    const w = (Number(ann.width) || 0) * sx;
    const h = (Number(ann.height) || 0) * sy;

    ctx.save();
    ctx.strokeStyle = ann.color || '#DC2626';
    ctx.fillStyle = ann.color || '#DC2626';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (ann.type === 'circle') {
      const rx = Math.abs(w / 2);
      const ry = Math.abs(h / 2);
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(rx, 8), Math.max(ry, 8), 0, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
      ctx.fill();
    } else if (ann.type === 'rectangle') {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.stroke();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.fill();
    } else if (ann.type === 'underline') {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineWidth = 3.5;
      ctx.stroke();
    } else if (ann.type === 'pen' && Array.isArray(ann.points) && ann.points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(ann.points[0].x * sx, ann.points[0].y * sy);
      for (let i = 1; i < ann.points.length; i++) {
        ctx.lineTo(ann.points[i].x * sx, ann.points[i].y * sy);
      }
      ctx.stroke();
    } else if (ann.type === 'comment') {
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, 2 * Math.PI);
      ctx.fillStyle = ann.color || '#DC2626';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', x, y);

      const txt = ann.text || 'Improve this';
      ctx.font = '600 12px sans-serif';
      const txtWidth = ctx.measureText(txt).width;
      const boxW = Math.min(Math.max(txtWidth + 20, 110), Math.max(140, cssW - x - 20));
      const boxH = 28;
      const boxX = Math.min(x + 14, Math.max(8, cssW - boxW - 8));
      const boxY = Math.max(6, y - 14);

      ctx.fillStyle = '#111827';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(boxX, boxY, boxW, boxH, 6);
      } else {
        ctx.rect(boxX, boxY, boxW, boxH);
      }
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, boxX + 10, boxY + boxH / 2, boxW - 18);
    }

    ctx.restore();
  });

  ctx.restore();
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  zoom,
  pageAnnotations,
  canDraw,
  tool,
  color,
  onAddAnnotation,
  onRequestCommentPrompt,
  activeCommentPrompt,
  commentText,
  setCommentText,
  onSubmitComment,
  onCancelComment,
  registerPageRef,
  registerCanvasRef,
}) {
  const pdfCanvasRef = useRef(null);
  const annCanvasRef = useRef(null);
  const [pageDims, setPageDims] = useState({ width: Math.round(780 * zoom), height: Math.round(1040 * zoom) });
  const [isDrawing, setIsDrawing] = useState(false);
  const [startNorm, setStartNorm] = useState({ x: 0, y: 0 });
  const [currentPoints, setCurrentPoints] = useState([]);
  const [previewShape, setPreviewShape] = useState(null);

  // Render the exact PDF page onto its own canvas
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let renderTask = null;

    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled) return;
      const baseViewport = page.getViewport({ scale: 1 });
      const targetCssWidth = Math.round(780 * zoom);
      const scale = targetCssWidth / baseViewport.width;
      const viewport = page.getViewport({ scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const cssW = Math.round(viewport.width);
      const cssH = Math.round(viewport.height);
      setPageDims({ width: cssW, height: cssH });

      const pdfCanvas = pdfCanvasRef.current;
      if (!pdfCanvas) return;
      pdfCanvas.width = Math.round(cssW * dpr);
      pdfCanvas.height = Math.round(cssH * dpr);
      pdfCanvas.style.width = `${cssW}px`;
      pdfCanvas.style.height = `${cssH}px`;

      const ctx = pdfCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderTask = page.render({ canvasContext: ctx, viewport });
      return renderTask.promise;
    }).catch(() => {});

    return () => {
      cancelled = true;
      if (renderTask && typeof renderTask.cancel === 'function') {
        try {
          renderTask.cancel();
        } catch (e) {}
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  // Size and redraw this page's annotation overlay canvas whenever annotations/zoom/preview change
  useEffect(() => {
    const canvas = annCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas._uvDpr = dpr;
    canvas.width = Math.round(pageDims.width * dpr);
    canvas.height = Math.round(pageDims.height * dpr);

    const items = previewShape ? [...pageAnnotations, previewShape] : pageAnnotations;
    drawAnnotationsOnCanvas(canvas, items, LEGACY_PDF_WIDTH, LEGACY_PDF_HEIGHT);
  }, [pageDims, pageAnnotations, previewShape]);

  const getNormalizedCoords = (e) => {
    const canvas = annCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handleMouseDown = (e) => {
    if (!canDraw) return;
    const { x, y } = getNormalizedCoords(e);

    if (tool === 'comment') {
      onRequestCommentPrompt({ page: pageNumber, x, y });
      return;
    }

    setIsDrawing(true);
    setStartNorm({ x, y });
    if (tool === 'pen') {
      setCurrentPoints([{ x, y }]);
    }
  };

  const handleMouseMove = (e) => {
    if (!isDrawing || !canDraw) return;
    const { x, y } = getNormalizedCoords(e);

    if (tool === 'pen') {
      const pts = [...currentPoints, { x, y }];
      setCurrentPoints(pts);
      setPreviewShape({ type: 'pen', points: pts, color, page: pageNumber, normalized: true });
    } else if (tool === 'circle' || tool === 'rectangle') {
      setPreviewShape({
        type: tool,
        x: startNorm.x,
        y: startNorm.y,
        width: x - startNorm.x,
        height: y - startNorm.y,
        color,
        page: pageNumber,
        normalized: true,
      });
    } else if (tool === 'underline') {
      setPreviewShape({
        type: 'underline',
        x: startNorm.x,
        y: startNorm.y,
        width: x - startNorm.x,
        color,
        page: pageNumber,
        normalized: true,
      });
    }
  };

  const handleMouseUp = (e) => {
    if (!isDrawing || !canDraw) return;
    setIsDrawing(false);
    setPreviewShape(null);
    const { x, y } = getNormalizedCoords(e);

    const minSize = 6 / Math.max(1, pageDims.width);
    const minHeight = 6 / Math.max(1, pageDims.height);

    if (tool === 'circle' || tool === 'rectangle') {
      const width = x - startNorm.x;
      const height = y - startNorm.y;
      if (Math.abs(width) > minSize || Math.abs(height) > minHeight) {
        onAddAnnotation({
          id: 'ann-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          page: pageNumber,
          type: tool,
          x: startNorm.x,
          y: startNorm.y,
          width,
          height,
          color,
          normalized: true,
        });
      }
    } else if (tool === 'underline') {
      const width = x - startNorm.x;
      if (Math.abs(width) > 10 / Math.max(1, pageDims.width)) {
        onAddAnnotation({
          id: 'ann-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          page: pageNumber,
          type: 'underline',
          x: startNorm.x,
          y: startNorm.y,
          width,
          color,
          normalized: true,
        });
      }
    } else if (tool === 'pen' && currentPoints.length > 1) {
      onAddAnnotation({
        id: 'ann-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        page: pageNumber,
        type: 'pen',
        points: currentPoints,
        color,
        normalized: true,
      });
      setCurrentPoints([]);
    }
  };

  const showPromptHere = activeCommentPrompt && activeCommentPrompt.page === pageNumber;

  return (
    <div
      ref={(el) => registerPageRef(pageNumber, el)}
      data-page-number={pageNumber}
      data-pdf-paper="true"
      style={{
        position: 'relative',
        width: pageDims.width,
        height: pageDims.height,
        backgroundColor: '#FFFFFF',
        borderRadius: '6px',
        boxShadow: '0 10px 28px rgba(15, 23, 42, 0.38)',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {/* Page number corner badge */}
      <div
        style={{
          position: 'absolute',
          top: 8,
          right: 10,
          zIndex: 15,
          backgroundColor: 'rgba(15, 23, 42, 0.72)',
          color: '#FFFFFF',
          fontSize: '0.6875rem',
          fontWeight: 700,
          padding: '2px 8px',
          borderRadius: '9999px',
          pointerEvents: 'none',
        }}
      >
        Page {pageNumber}
      </div>

      {/* Rendered PDF page */}
      <canvas
        ref={(el) => {
          pdfCanvasRef.current = el;
          registerCanvasRef(pageNumber, 'pdf', el);
        }}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />

      {/* Page-locked annotation overlay canvas (scrolls strictly with this page) */}
      <canvas
        ref={(el) => {
          annCanvasRef.current = el;
          registerCanvasRef(pageNumber, 'ann', el);
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={(e) => {
          if (isDrawing) handleMouseUp(e);
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          zIndex: 10,
          cursor: canDraw ? (tool === 'comment' ? 'cell' : 'crosshair') : 'default',
          pointerEvents: canDraw ? 'auto' : 'none',
        }}
      />

      {/* Comment prompt anchored inside this exact page */}
      {showPromptHere && (
        <div
          style={{
            position: 'absolute',
            left: Math.min(Math.max(12, activeCommentPrompt.x * pageDims.width), Math.max(12, pageDims.width - 285)),
            top: Math.min(Math.max(12, activeCommentPrompt.y * pageDims.height), Math.max(12, pageDims.height - 150)),
            backgroundColor: '#FFFFFF',
            border: '2px solid #DC2626',
            borderRadius: '10px',
            padding: '0.875rem',
            boxShadow: '0 12px 30px rgba(0,0,0,0.28)',
            zIndex: 30,
            width: 270,
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#DC2626', marginBottom: 4 }}>
            📍 Add Mistake Comment (Page {pageNumber})
          </div>
          <form onSubmit={onSubmitComment}>
            <input
              type="text"
              autoFocus
              required
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="e.g. This is a mistake, please improve."
              className="input-field"
              style={{ fontSize: '0.75rem', padding: '0.4rem 0.6rem', marginBottom: '0.5rem' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.375rem' }}>
              <button
                type="button"
                onClick={onCancelComment}
                className="btn btn-secondary"
                style={{ fontSize: '0.6875rem', padding: '0.2rem 0.5rem' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ fontSize: '0.6875rem', padding: '0.2rem 0.6rem', backgroundColor: '#DC2626' }}
              >
                Pin Note
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function PdfAnnotationStudio({
  note,
  onClose,
  onSaveRevision,
  onApprove,
  readOnly = false,
  onOpenResubmit,
}) {
  const [activeTab, setActiveTab] = useState('original'); // 'original' | 'studio'
  const [interactionMode, setInteractionMode] = useState(readOnly ? 'read' : 'draw'); // 'read' | 'draw'
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [numPages, setNumPages] = useState(() => Math.max(1, Number(note?.pages) || 1));
  const [zoom, setZoom] = useState(1); // 0.75 to 1.4
  const [tool, setTool] = useState('circle'); // 'circle' | 'rectangle' | 'underline' | 'comment' | 'pen'
  const [color, setColor] = useState('#DC2626');

  // Annotations stored per page: array of { id, page, type, x, y, width, height, color, text, points, normalized }
  const [annotations, setAnnotations] = useState(() => {
    return Array.isArray(note?.annotations) && note.annotations.length > 0
      ? note.annotations.map((a) => ({ ...a, page: a.page || 1 }))
      : [];
  });

  const [reviewFeedback, setReviewFeedback] = useState(
    note?.reviewFeedback || 'Please correct the circled mistakes and improve step derivations in the highlighted box.'
  );

  const [activeCommentPrompt, setActiveCommentPrompt] = useState(null); // { page, x, y }
  const [commentText, setCommentText] = useState('This is a mistake, please improve.');
  const [isDrawingSheet, setIsDrawingSheet] = useState(false);
  const [sheetStartNorm, setSheetStartNorm] = useState({ x: 0, y: 0 });
  const [sheetPoints, setSheetPoints] = useState([]);
  const [sheetPreview, setSheetPreview] = useState(null);

  const sheetCanvasRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const pageRefs = useRef({});
  const canvasRegistry = useRef({});

  const registerPageRef = useCallback((pageNum, el) => {
    if (el) pageRefs.current[pageNum] = el;
    else delete pageRefs.current[pageNum];
  }, []);

  const registerCanvasRef = useCallback((pageNum, kind, el) => {
    if (!canvasRegistry.current[pageNum]) canvasRegistry.current[pageNum] = {};
    if (el) canvasRegistry.current[pageNum][kind] = el;
    else delete canvasRegistry.current[pageNum][kind];
  }, []);

  // Resolve the exact uploaded PDF URL (server file or IndexedDB blob)
  useEffect(() => {
    let active = true;
    let objectUrlToRevoke = null;

    resolveExactPdfUrl(note).then((url) => {
      if (!active) {
        if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
        return;
      }
      if (url && url.startsWith('blob:')) {
        objectUrlToRevoke = url;
      }
      setResolvedPdfUrl(url);
      if (url) {
        setActiveTab('original');
      } else {
        setActiveTab('studio');
      }
    });

    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [note]);

  // Load PDF document via pdfjs-dist so every page renders with page-locked annotation overlays
  useEffect(() => {
    if (!resolvedPdfUrl) {
      setPdfDoc(null);
      setPdfError('');
      setPdfLoading(false);
      return;
    }

    let cancelled = false;
    let loadedDoc = null;
    setPdfLoading(true);
    setPdfError('');

    const loadPdf = async () => {
      try {
        const task = pdfjsLib.getDocument({ url: resolvedPdfUrl, withCredentials: false });
        loadedDoc = await task.promise;
      } catch (firstErr) {
        const resp = await fetch(resolvedPdfUrl);
        if (!resp.ok) throw new Error('Unable to load PDF document.');
        const buf = await resp.arrayBuffer();
        const task = pdfjsLib.getDocument({ data: buf });
        loadedDoc = await task.promise;
      }

      if (cancelled) {
        if (loadedDoc && typeof loadedDoc.destroy === 'function') {
          loadedDoc.destroy().catch(() => {});
        }
        return;
      }

      setPdfDoc(loadedDoc);
      setNumPages(loadedDoc.numPages || 1);
      setCurrentPage(1);
      setPdfLoading(false);
    };

    loadPdf().catch((err) => {
      if (cancelled) return;
      setPdfDoc(null);
      setPdfError(err?.message || 'Could not render PDF preview.');
      setPdfLoading(false);
    });

    return () => {
      cancelled = true;
      if (loadedDoc && typeof loadedDoc.destroy === 'function') {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [resolvedPdfUrl]);

  const totalPages = pdfDoc ? pdfDoc.numPages : Math.max(1, Number(numPages) || 1);
  const pageAnnotations = annotations.filter((a) => (a.page || 1) === currentPage);

  // Track visible page automatically while scrolling through PDF pages
  const handleScrollSync = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || !pdfDoc) return;
    const containerRect = container.getBoundingClientRect();
    const targetY = containerRect.top + containerRect.height * 0.35;

    let closestPage = currentPage;
    let smallestDist = Infinity;

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const el = pageRefs.current[p];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.top <= targetY && r.bottom >= targetY) {
        closestPage = p;
        smallestDist = 0;
        break;
      }
      const dist = Math.min(Math.abs(r.top - targetY), Math.abs(r.bottom - targetY));
      if (dist < smallestDist) {
        smallestDist = dist;
        closestPage = p;
      }
    }

    if (closestPage !== currentPage) {
      setCurrentPage(closestPage);
    }
  }, [pdfDoc, currentPage]);

  const scrollToPage = useCallback((targetPage) => {
    const clamped = Math.max(1, Math.min(totalPages, targetPage));
    setCurrentPage(clamped);
    const el = pageRefs.current[clamped];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [totalPages]);

  // Fallback sheet canvas redraw (only used when note has no binary PDF attached)
  const sheetW = Math.round(LEGACY_SHEET_WIDTH * zoom);
  const sheetH = Math.round(LEGACY_SHEET_HEIGHT * zoom);

  useEffect(() => {
    if (activeTab !== 'studio' && resolvedPdfUrl) return;
    const canvas = sheetCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas._uvDpr = dpr;
    canvas.width = Math.round(sheetW * dpr);
    canvas.height = Math.round(sheetH * dpr);
    const items = sheetPreview ? [...pageAnnotations, sheetPreview] : pageAnnotations;
    drawAnnotationsOnCanvas(canvas, items, LEGACY_SHEET_WIDTH, LEGACY_SHEET_HEIGHT);
  }, [activeTab, resolvedPdfUrl, sheetW, sheetH, pageAnnotations, sheetPreview]);

  const getSheetNormalizedCoords = (e) => {
    const canvas = sheetCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleSheetMouseDown = (e) => {
    if (readOnly || interactionMode !== 'draw') return;
    const { x, y } = getSheetNormalizedCoords(e);
    if (tool === 'comment') {
      setActiveCommentPrompt({ page: currentPage, x, y });
      return;
    }
    setIsDrawingSheet(true);
    setSheetStartNorm({ x, y });
    if (tool === 'pen') setSheetPoints([{ x, y }]);
  };

  const handleSheetMouseMove = (e) => {
    if (!isDrawingSheet || readOnly) return;
    const { x, y } = getSheetNormalizedCoords(e);
    if (tool === 'pen') {
      const pts = [...sheetPoints, { x, y }];
      setSheetPoints(pts);
      setSheetPreview({ type: 'pen', points: pts, color, page: currentPage, normalized: true });
    } else if (tool === 'circle' || tool === 'rectangle') {
      setSheetPreview({
        type: tool,
        x: sheetStartNorm.x,
        y: sheetStartNorm.y,
        width: x - sheetStartNorm.x,
        height: y - sheetStartNorm.y,
        color,
        page: currentPage,
        normalized: true,
      });
    } else if (tool === 'underline') {
      setSheetPreview({
        type: 'underline',
        x: sheetStartNorm.x,
        y: sheetStartNorm.y,
        width: x - sheetStartNorm.x,
        color,
        page: currentPage,
        normalized: true,
      });
    }
  };

  const handleSheetMouseUp = (e) => {
    if (!isDrawingSheet || readOnly) return;
    setIsDrawingSheet(false);
    setSheetPreview(null);
    const { x, y } = getSheetNormalizedCoords(e);
    const minW = 6 / Math.max(1, sheetW);
    const minH = 6 / Math.max(1, sheetH);

    if (tool === 'circle' || tool === 'rectangle') {
      const width = x - sheetStartNorm.x;
      const height = y - sheetStartNorm.y;
      if (Math.abs(width) > minW || Math.abs(height) > minH) {
        setAnnotations((prev) => [
          ...prev,
          {
            id: 'ann-' + Date.now(),
            page: currentPage,
            type: tool,
            x: sheetStartNorm.x,
            y: sheetStartNorm.y,
            width,
            height,
            color,
            normalized: true,
          },
        ]);
      }
    } else if (tool === 'underline') {
      const width = x - sheetStartNorm.x;
      if (Math.abs(width) > 10 / Math.max(1, sheetW)) {
        setAnnotations((prev) => [
          ...prev,
          {
            id: 'ann-' + Date.now(),
            page: currentPage,
            type: 'underline',
            x: sheetStartNorm.x,
            y: sheetStartNorm.y,
            width,
            color,
            normalized: true,
          },
        ]);
      }
    } else if (tool === 'pen' && sheetPoints.length > 1) {
      setAnnotations((prev) => [
        ...prev,
        {
          id: 'ann-' + Date.now(),
          page: currentPage,
          type: 'pen',
          points: sheetPoints,
          color,
          normalized: true,
        },
      ]);
      setSheetPoints([]);
    }
  };

  const handleAddAnnotation = useCallback((newAnn) => {
    setAnnotations((prev) => [...prev, newAnn]);
  }, []);

  const handleAddComment = (e) => {
    e.preventDefault();
    if (!activeCommentPrompt) return;
    const newAnn = {
      id: 'ann-' + Date.now(),
      page: activeCommentPrompt.page || currentPage,
      type: 'comment',
      x: activeCommentPrompt.x,
      y: activeCommentPrompt.y,
      color,
      text: commentText.trim() || 'This is a mistake, please improve.',
      normalized: true,
    };
    setAnnotations((prev) => [...prev, newAnn]);
    setActiveCommentPrompt(null);
    setCommentText('This is a mistake, please improve.');
  };

  const handleUndo = () => {
    setAnnotations((prev) => {
      const filtered = [...prev];
      const lastIndex = filtered.findLastIndex((a) => (a.page || 1) === currentPage);
      if (lastIndex !== -1) {
        filtered.splice(lastIndex, 1);
      }
      return filtered;
    });
  };

  const handleClear = () => {
    if (window.confirm(`Clear all visual markup on Page ${currentPage}?`)) {
      setAnnotations((prev) => prev.filter((a) => (a.page || 1) !== currentPage));
    }
  };

  const handleSubmitRevision = () => {
    let previewUrl = '';
    try {
      const firstMarkedPage = annotations[0]?.page || currentPage;
      const entry = canvasRegistry.current[firstMarkedPage];
      const exportScaledJpeg = (sourceCanvas) => {
        const maxW = 900;
        const scale = Math.min(1, maxW / Math.max(1, sourceCanvas.width));
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(sourceCanvas.width * scale));
        out.height = Math.max(1, Math.round(sourceCanvas.height * scale));
        const octx = out.getContext('2d');
        octx.fillStyle = '#FFFFFF';
        octx.fillRect(0, 0, out.width, out.height);
        octx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
        return out.toDataURL('image/jpeg', 0.68);
      };
      if (entry?.pdf && entry?.ann) {
        const tmp = document.createElement('canvas');
        tmp.width = entry.pdf.width;
        tmp.height = entry.pdf.height;
        const tctx = tmp.getContext('2d');
        tctx.drawImage(entry.pdf, 0, 0);
        tctx.drawImage(entry.ann, 0, 0);
        previewUrl = exportScaledJpeg(tmp);
      } else if (sheetCanvasRef.current) {
        previewUrl = exportScaledJpeg(sheetCanvasRef.current);
      }
    } catch (e) {}

    onSaveRevision({
      reason: reviewFeedback,
      annotations,
      annotatedPreview: previewUrl,
    });
  };

  const authorName = note?.author?.name || note?.author || 'Student';
  const university = note?.author?.university || note?.university || 'University';
  const noteTitle = note?.title || 'Academic Notes';
  const courseCode = note?.course || 'CS305';
  const subjectName = note?.subject || 'Computer Science';
  const description = note?.description || 'Curriculum notes and lecture derivations.';

  const targetPdfUrl = resolvedPdfUrl;
  const canDrawOnPdf = !readOnly && interactionMode === 'draw';
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        zIndex: 999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
      }}
    >
      <div
        className="card anim-fade-in-up"
        style={{
          width: '100%',
          maxWidth: 1360,
          height: 'calc(100vh - 24px)',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
          overflow: 'hidden',
          padding: 0,
        }}
      >
        {/* Top Header Bar */}
        <div
          style={{
            padding: '0.875rem 1.5rem',
            backgroundColor: '#0F172A',
            color: '#FFFFFF',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            borderBottom: '1px solid #334155',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 26, color: readOnly ? '#F59E0B' : '#EF4444' }}
            >
              {readOnly ? 'find_in_page' : 'draw'}
            </span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                  {noteTitle}
                </h2>
                <span
                  style={{
                    backgroundColor: '#1E293B',
                    color: '#94A3B8',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  {courseCode}
                </span>
                <span
                  style={{
                    backgroundColor: readOnly ? 'rgba(245, 158, 11, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                    color: readOnly ? '#FCD34D' : '#FCA5A5',
                    border: `1px solid ${readOnly ? '#F59E0B' : '#EF4444'}`,
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                  }}
                >
                  {readOnly ? 'Student Feedback & Markup View' : 'Faculty PDF Annotation Studio'}
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: 2 }}>
                Uploaded by <strong style={{ color: '#E2E8F0' }}>{authorName}</strong> ({university}) • {note?.fileName || `${noteTitle}.pdf`}
              </div>
            </div>
          </div>

          {/* View Mode Tabs & Close */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {targetPdfUrl && (
              <>
                <a
                  href={targetPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    backgroundColor: '#16A34A',
                    color: '#FFFFFF',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>open_in_new</span>
                  Open PDF
                </a>
                {!readOnly && (
                  <div style={{ display: 'flex', backgroundColor: '#1E293B', borderRadius: '8px', padding: '3px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('original');
                        setInteractionMode('read');
                      }}
                      style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        backgroundColor: activeTab === 'original' && interactionMode === 'read' ? '#3B82F6' : 'transparent',
                        color: '#FFFFFF',
                      }}
                    >
                      📄 View Uploaded PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('original');
                        setInteractionMode('draw');
                      }}
                      style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        backgroundColor: activeTab === 'original' && interactionMode === 'draw' ? '#DC2626' : 'transparent',
                        color: '#FFFFFF',
                      }}
                    >
                      ✏️ Markup Overlay
                    </button>
                  </div>
                )}
              </>
            )}

            <button
              onClick={onClose}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                cursor: 'pointer',
                color: '#FFFFFF',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title="Close Studio"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        {/* Toolbar: Markup Tools, Page Navigator & Zoom */}
        <div
          style={{
            padding: '0.625rem 1.5rem',
            backgroundColor: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          {/* Left: Tools or Read-Only Inspection Info */}
          {!readOnly && (activeTab === 'studio' || interactionMode === 'draw') ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Correction Tools:
              </span>

              {[
                { id: 'circle', label: 'Circle (गोल)', icon: 'radio_button_unchecked', tip: 'Draw circle around mistake' },
                { id: 'rectangle', label: 'Square (चौकोन)', icon: 'crop_square', tip: 'Draw rectangle box on mistake' },
                { id: 'underline', label: 'Underline (अधोरेखित)', icon: 'horizontal_rule', tip: 'Underline wrong line' },
                { id: 'comment', label: 'Comment Note', icon: 'sticky_note_2', tip: 'Pin "This is a mistake, please improve"' },
                { id: 'pen', label: 'Marker Pen', icon: 'draw', tip: 'Freehand pen' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  title={t.tip}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: tool === t.id ? 700 : 500,
                    border: '1px solid',
                    backgroundColor: tool === t.id ? '#0F172A' : '#FFFFFF',
                    color: tool === t.id ? '#FFFFFF' : '#334155',
                    borderColor: tool === t.id ? '#0F172A' : '#CBD5E1',
                    cursor: 'pointer',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>{t.icon}</span>
                  {t.label}
                </button>
              ))}

              {/* Color swatches */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginLeft: '0.25rem' }}>
                {['#DC2626', '#EA580C', '#2563EB', '#7C3AED'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      backgroundColor: c,
                      border: color === c ? '2px solid #0F172A' : '1px solid #CBD5E1',
                      cursor: 'pointer',
                      boxShadow: color === c ? '0 0 0 2px #FFFFFF' : 'none',
                    }}
                    title="Select Color"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleUndo}
                disabled={pageAnnotations.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  padding: '0.3rem 0.5rem',
                  fontSize: '0.75rem',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  cursor: pageAnnotations.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: pageAnnotations.length === 0 ? 0.4 : 1,
                }}
                title="Undo last mark on current page"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>undo</span>
                Undo
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={pageAnnotations.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  padding: '0.3rem 0.5rem',
                  fontSize: '0.75rem',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  color: '#DC2626',
                  cursor: pageAnnotations.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: pageAnnotations.length === 0 ? 0.4 : 1,
                }}
                title="Clear page markup"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>delete_sweep</span>
                Clear Page
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
                {readOnly
                  ? 'Student Inspection Mode: Teacher remarks stay pinned to each marked page & sentence'
                  : 'Scroll & Read Mode: Switch to "Markup Overlay" above to draw corrections'}
              </span>
            </div>
          )}

          {/* Right: Page Navigation & Zoom */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', backgroundColor: '#FFFFFF', padding: '2px 6px', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => scrollToPage(currentPage - 1)}
                style={{ background: 'none', border: 'none', cursor: currentPage <= 1 ? 'default' : 'pointer', opacity: currentPage <= 1 ? 0.3 : 1, display: 'flex', alignItems: 'center' }}
                title="Previous Page"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>chevron_left</span>
              </button>

              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F172A', minWidth: 78, textAlign: 'center' }}>
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => scrollToPage(currentPage + 1)}
                style={{ background: 'none', border: 'none', cursor: currentPage >= totalPages ? 'default' : 'pointer', opacity: currentPage >= totalPages ? 0.3 : 1, display: 'flex', alignItems: 'center' }}
                title="Next Page"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>chevron_right</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#FFFFFF', padding: '2px 6px', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(1))))}
                style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                title="Zoom Out"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>zoom_out</span>
              </button>
              <span style={{ fontSize: '0.6875rem', fontWeight: 700, minWidth: 36, textAlign: 'center' }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(1))))}
                style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                title="Zoom In"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>zoom_in</span>
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                style={{ fontSize: '0.6875rem', background: 'none', border: 'none', color: '#2563EB', cursor: 'pointer', fontWeight: 600, paddingLeft: 4 }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Studio Body: Document Canvas + Feedback Sidebar */}
        <div className="uv-studio-body">
          {/* Main Document Scrollport */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScrollSync}
            style={{
              flex: 1,
              backgroundColor: '#475569',
              overflowY: 'auto',
              overflowX: 'auto',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '20px',
              padding: '24px 16px',
            }}
          >
            {activeTab === 'original' && targetPdfUrl ? (
              pdfLoading ? (
                <div style={{ color: '#FFFFFF', padding: '3rem', textAlign: 'center' }}>
                  <div className="spinner" style={{ width: 34, height: 34, borderWidth: 3, margin: '0 auto 1rem' }} />
                  <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>Loading PDF pages for anchored markup...</div>
                </div>
              ) : pdfError ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', gap: '1rem', padding: '2rem', textAlign: 'center' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 44, color: '#FCA5A5' }}>error</span>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 700 }}>{pdfError}</div>
                  <a href={targetPdfUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                    Open PDF in New Tab
                  </a>
                </div>
              ) : pdfDoc ? (
                pageNumbers.map((pageNum) => (
                  <PdfPageCanvas
                    key={pageNum}
                    pdfDoc={pdfDoc}
                    pageNumber={pageNum}
                    zoom={zoom}
                    pageAnnotations={annotations.filter((a) => (a.page || 1) === pageNum)}
                    canDraw={canDrawOnPdf}
                    tool={tool}
                    color={color}
                    onAddAnnotation={handleAddAnnotation}
                    onRequestCommentPrompt={(prompt) => setActiveCommentPrompt(prompt)}
                    activeCommentPrompt={activeCommentPrompt}
                    commentText={commentText}
                    setCommentText={setCommentText}
                    onSubmitComment={handleAddComment}
                    onCancelComment={() => setActiveCommentPrompt(null)}
                    registerPageRef={registerPageRef}
                    registerCanvasRef={registerCanvasRef}
                  />
                ))
              ) : null
            ) : (
              /* Summary Document Sheet (shown only when no uploaded PDF file is attached) */
              <div
                style={{
                  width: sheetW,
                  minHeight: sheetH,
                  backgroundColor: '#FFFFFF',
                  borderRadius: '6px',
                  boxShadow: '0 12px 35px rgba(0, 0, 0, 0.45)',
                  position: 'relative',
                  overflow: 'hidden',
                  userSelect: 'none',
                  transformOrigin: 'top center',
                  marginBottom: '2rem',
                  flexShrink: 0,
                }}
              >
                {/* Document Header */}
                <div style={{ padding: '2rem 2.5rem 1rem', borderBottom: '2px solid #0F172A' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.06em', color: '#16A34A', textTransform: 'uppercase' }}>
                        {university} • Academic Vault Repository
                      </div>
                      <h1 style={{ fontSize: '1.625rem', fontWeight: 900, color: '#0F172A', margin: '4px 0 0', lineHeight: 1.2 }}>
                        {noteTitle}
                      </h1>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="badge badge-gray" style={{ fontSize: '0.8125rem', fontWeight: 700 }}>
                        {courseCode} - {subjectName}
                      </span>
                      <div style={{ fontSize: '0.6875rem', color: '#64748B', marginTop: 4 }}>
                        Author: <strong>{authorName}</strong>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.8125rem', color: '#334155', backgroundColor: '#F8FAFC', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #E2E8F0', lineHeight: 1.5 }}>
                    <strong>Abstract &amp; Summary:</strong> {description}
                  </div>
                </div>

                {/* Note Metadata Preview Body */}
                <div style={{ padding: '2rem 2.5rem', color: '#1E293B', fontSize: '0.875rem', lineHeight: 1.75 }}>
                  <div style={{ padding: '1.25rem', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', marginBottom: '1.5rem' }}>
                    <strong style={{ color: '#92400E' }}>Sample / Seeded Vault Entry</strong>
                    <p style={{ margin: '6px 0 0', fontSize: '0.8125rem', color: '#78350F' }}>
                      This seeded preview entry does not have a binary PDF attached on disk. Newly uploaded student PDFs open directly in the page-anchored PDF studio.
                    </p>
                  </div>
                  <p><strong>File Name:</strong> {note?.fileName || `${noteTitle}.pdf`}</p>
                  <p><strong>Course:</strong> {courseCode} ({subjectName})</p>
                  <p><strong>Professor:</strong> {note?.professor || 'Department Faculty'}</p>
                  <p><strong>Pages:</strong> {note?.pages || 1}</p>

                  <div style={{ marginTop: '3rem', paddingTop: '1rem', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', fontSize: '0.6875rem', color: '#94A3B8' }}>
                    <span>UniVibe Collegiate Course Vault • Verified Repository</span>
                    <span>Page {currentPage} of {totalPages}</span>
                  </div>
                </div>

                {/* Transparent Interactive Markup Canvas */}
                <canvas
                  ref={sheetCanvasRef}
                  onMouseDown={handleSheetMouseDown}
                  onMouseMove={handleSheetMouseMove}
                  onMouseUp={handleSheetMouseUp}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    cursor: readOnly || interactionMode !== 'draw' ? 'default' : tool === 'comment' ? 'cell' : 'crosshair',
                    pointerEvents: readOnly || interactionMode !== 'draw' ? 'none' : 'auto',
                  }}
                />

                {activeCommentPrompt && (
                  <div
                    style={{
                      position: 'absolute',
                      left: Math.min(activeCommentPrompt.x * sheetW, Math.max(12, sheetW - 285)),
                      top: Math.min(activeCommentPrompt.y * sheetH, Math.max(12, sheetH - 150)),
                      backgroundColor: '#FFFFFF',
                      border: '2px solid #DC2626',
                      borderRadius: '10px',
                      padding: '0.875rem',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.25)',
                      zIndex: 30,
                      width: 270,
                    }}
                  >
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#DC2626', marginBottom: 4 }}>
                      📍 Add Mistake Comment
                    </div>
                    <form onSubmit={handleAddComment}>
                      <input
                        type="text"
                        autoFocus
                        required
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="e.g. This is a mistake, please improve."
                        className="input-field"
                        style={{ fontSize: '0.75rem', padding: '0.4rem 0.6rem', marginBottom: '0.5rem' }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.375rem' }}>
                        <button
                          type="button"
                          onClick={() => setActiveCommentPrompt(null)}
                          className="btn btn-secondary"
                          style={{ fontSize: '0.6875rem', padding: '0.2rem 0.5rem' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ fontSize: '0.6875rem', padding: '0.2rem 0.6rem', backgroundColor: '#DC2626' }}
                        >
                          Pin Note
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Sidebar Console */}
          <div className="uv-studio-sidebar">
            <div>
              {/* Sidebar Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                  {readOnly ? 'Teacher Corrections Log' : 'Faculty Markup Log'}
                </h3>
                <span className="badge badge-amber" style={{ fontSize: '0.6875rem' }}>
                  {annotations.length} Total Marks
                </span>
              </div>

              {/* Helpful Guidance */}
              <div
                style={{
                  padding: '0.75rem',
                  borderRadius: '8px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  fontSize: '0.75rem',
                  color: '#475569',
                  lineHeight: 1.5,
                  marginBottom: '1rem',
                }}
              >
                {readOnly ? (
                  <span>
                    Faculty has pinned corrections to specific pages and sentences. Click any mark below to jump directly to that page.
                  </span>
                ) : (
                  <span>
                    Click and drag <strong>Circle (गोल)</strong> or <strong>Square (चौकोन)</strong> directly over wrong steps on any page. Marks remain locked to that exact page &amp; area when scrolling.
                  </span>
                )}
              </div>

              {/* List of Marked Mistake Items (All Pages, clickable to jump to page) */}
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                    Marked Items (Viewing Page {currentPage})
                  </span>
                  {pageAnnotations.length > 0 && (
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#DC2626' }}>
                      {pageAnnotations.length} on this page
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 220, overflowY: 'auto' }}>
                  {annotations.length === 0 ? (
                    <div style={{ padding: '0.875rem', textAlign: 'center', fontSize: '0.75rem', color: '#94A3B8', backgroundColor: '#F8FAFC', borderRadius: '6px' }}>
                      {readOnly ? 'No markup on this document.' : 'No marks yet. Select Markup Overlay and draw on any page.'}
                    </div>
                  ) : (
                    annotations.map((ann, idx) => {
                      const annPage = ann.page || 1;
                      const isOnCurrentPage = annPage === currentPage;
                      return (
                        <div
                          key={ann.id || idx}
                          onClick={() => scrollToPage(annPage)}
                          style={{
                            padding: '0.5rem 0.625rem',
                            borderRadius: '6px',
                            backgroundColor: isOnCurrentPage ? '#FEF2F2' : '#F8FAFC',
                            border: isOnCurrentPage ? '1px solid #FCA5A5' : '1px solid #E2E8F0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                          }}
                          title={`Jump to Page ${annPage}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', minWidth: 0 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 16, color: ann.color || '#DC2626', flexShrink: 0 }}>
                              {ann.type === 'circle' ? 'radio_button_unchecked' : ann.type === 'rectangle' ? 'crop_square' : ann.type === 'underline' ? 'horizontal_rule' : ann.type === 'pen' ? 'draw' : 'chat_bubble'}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ color: '#991B1B' }}>
                                #{idx + 1} {ann.type === 'circle' ? 'Circle' : ann.type === 'rectangle' ? 'Square' : ann.type === 'underline' ? 'Underline' : ann.type === 'pen' ? 'Pen' : 'Comment'} • Pg {annPage}
                              </strong>
                              {ann.text && (
                                <div style={{ color: '#B91C1C', fontSize: '0.6875rem', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  &ldquo;{ann.text}&rdquo;
                                </div>
                              )}
                            </div>
                          </div>

                          {!readOnly && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
                              }}
                              style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: 2, flexShrink: 0 }}
                              title="Remove this mark"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Feedback Instructions Box */}
              <div>
                <label className="label" style={{ fontWeight: 700, fontSize: '0.75rem', color: '#0F172A' }}>
                  {readOnly ? 'Teacher Revision Notice' : 'Faculty Feedback & Instructions'}
                </label>
                {readOnly ? (
                  <div
                    style={{
                      padding: '0.75rem',
                      borderRadius: '8px',
                      backgroundColor: '#FFFBEB',
                      border: '1px solid #FDE68A',
                      fontSize: '0.8125rem',
                      color: '#92400E',
                      lineHeight: 1.5,
                    }}
                  >
                    {note?.reviewFeedback || 'Please address the highlighted mistakes and resubmit your revised study guide.'}
                  </div>
                ) : (
                  <textarea
                    rows="3"
                    value={reviewFeedback}
                    onChange={(e) => setReviewFeedback(e.target.value)}
                    placeholder="Enter revision instructions for the student (e.g. Please correct circled derivations on Page 1)..."
                    className="input-field"
                    style={{ fontSize: '0.75rem' }}
                  />
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '1rem', marginTop: '1rem' }}>
              {readOnly ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {onOpenResubmit && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenResubmit(note);
                      }}
                      className="btn btn-primary btn-press"
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem',
                        fontWeight: 700,
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>upload_file</span>
                      Edit &amp; Resubmit Corrected PDF
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-secondary"
                    style={{ width: '100%' }}
                  >
                    Close Preview
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={handleSubmitRevision}
                    className="btn btn-primary btn-press"
                    style={{
                      width: '100%',
                      backgroundColor: '#DC2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                      fontWeight: 700,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>assignment_return</span>
                    Request Revision (Save Markup)
                  </button>

                  <button
                    type="button"
                    onClick={() => onApprove(note)}
                    className="btn btn-secondary btn-press"
                    style={{
                      width: '100%',
                      borderColor: '#16A34A',
                      color: '#16A34A',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                      fontWeight: 700,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
                    Accept &amp; Grant Seal
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
