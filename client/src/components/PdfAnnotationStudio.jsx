import { useState, useRef, useEffect, useCallback } from 'react';

export default function PdfAnnotationStudio({
  note,
  onClose,
  onSaveRevision,
  onApprove,
  readOnly = false,
  onOpenResubmit,
}) {
  const [activeTab, setActiveTab] = useState('studio'); // 'studio' | 'original'
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(3, Number(note?.pages) || 3);
  const [zoom, setZoom] = useState(1); // 0.8 to 1.3
  const [tool, setTool] = useState('circle'); // 'circle' | 'rectangle' | 'underline' | 'comment' | 'pen'
  const [color, setColor] = useState('#DC2626'); // Red for error markup

  // Annotations stored per page: array of { id, page, type, x, y, width, height, color, text, points }
  const [annotations, setAnnotations] = useState(() => {
    return Array.isArray(note?.annotations) && note.annotations.length > 0
      ? note.annotations.map((a) => ({ ...a, page: a.page || 1 }))
      : [];
  });

  const [reviewFeedback, setReviewFeedback] = useState(
    note?.reviewFeedback || 'Please correct the circled mistakes and improve step derivations in the highlighted box.'
  );

  const [activeCommentPrompt, setActiveCommentPrompt] = useState(null); // { x, y }
  const [commentText, setCommentText] = useState('This is a mistake, please improve.');
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [currentPoints, setCurrentPoints] = useState([]);

  const canvasRef = useRef(null);

  // Filter annotations for current page
  const pageAnnotations = annotations.filter((a) => (a.page || 1) === currentPage);

  // Redraw canvas
  const redrawCanvas = useCallback(
    (extraShape = null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const itemsToDraw = extraShape ? [...pageAnnotations, extraShape] : pageAnnotations;

      itemsToDraw.forEach((ann) => {
        ctx.save();
        ctx.strokeStyle = ann.color || '#DC2626';
        ctx.fillStyle = ann.color || '#DC2626';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (ann.type === 'circle') {
          const rx = Math.abs(ann.width / 2);
          const ry = Math.abs(ann.height / 2);
          const cx = ann.x + ann.width / 2;
          const cy = ann.y + ann.height / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(rx, 10), Math.max(ry, 10), 0, 0, 2 * Math.PI);
          ctx.stroke();
          // Soft translucent fill
          ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
          ctx.fill();
        } else if (ann.type === 'rectangle') {
          ctx.beginPath();
          ctx.rect(ann.x, ann.y, ann.width, ann.height);
          ctx.stroke();
          // Soft translucent fill
          ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
          ctx.fill();
        } else if (ann.type === 'underline') {
          ctx.beginPath();
          ctx.moveTo(ann.x, ann.y);
          ctx.lineTo(ann.x + ann.width, ann.y);
          ctx.lineWidth = 4;
          ctx.stroke();
        } else if (ann.type === 'pen' && Array.isArray(ann.points) && ann.points.length > 1) {
          ctx.beginPath();
          ctx.moveTo(ann.points[0].x, ann.points[0].y);
          for (let i = 1; i < ann.points.length; i++) {
            ctx.lineTo(ann.points[i].x, ann.points[i].y);
          }
          ctx.stroke();
        } else if (ann.type === 'comment') {
          // Pin icon badge
          ctx.beginPath();
          ctx.arc(ann.x, ann.y, 11, 0, 2 * Math.PI);
          ctx.fillStyle = ann.color || '#DC2626';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', ann.x, ann.y);

          // Callout sticky comment banner
          const txt = ann.text || 'Improve this';
          ctx.font = '600 12px sans-serif';
          const txtWidth = ctx.measureText(txt).width;
          const boxW = Math.max(txtWidth + 20, 110);
          const boxH = 28;
          const boxX = ann.x + 14;
          const boxY = ann.y - 14;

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
          ctx.fillText(txt, boxX + 10, boxY + boxH / 2);
        }

        ctx.restore();
      });
    },
    [pageAnnotations]
  );

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas, currentPage]);

  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e) => {
    if (readOnly) return;
    const { x, y } = getCanvasCoords(e);

    if (tool === 'comment') {
      setActiveCommentPrompt({ x, y });
      return;
    }

    setIsDrawing(true);
    setStartPos({ x, y });
    if (tool === 'pen') {
      setCurrentPoints([{ x, y }]);
    }
  };

  const handleMouseMove = (e) => {
    if (!isDrawing || readOnly) return;
    const { x, y } = getCanvasCoords(e);

    if (tool === 'pen') {
      const pts = [...currentPoints, { x, y }];
      setCurrentPoints(pts);
      redrawCanvas({ type: 'pen', points: pts, color, page: currentPage });
    } else if (tool === 'circle') {
      const width = x - startPos.x;
      const height = y - startPos.y;
      redrawCanvas({ type: 'circle', x: startPos.x, y: startPos.y, width, height, color, page: currentPage });
    } else if (tool === 'rectangle') {
      const width = x - startPos.x;
      const height = y - startPos.y;
      redrawCanvas({ type: 'rectangle', x: startPos.x, y: startPos.y, width, height, color, page: currentPage });
    } else if (tool === 'underline') {
      const width = x - startPos.x;
      redrawCanvas({ type: 'underline', x: startPos.x, y: startPos.y, width, color, page: currentPage });
    }
  };

  const handleMouseUp = (e) => {
    if (!isDrawing || readOnly) return;
    setIsDrawing(false);
    const { x, y } = getCanvasCoords(e);

    let newShape = null;

    if (tool === 'circle') {
      const width = x - startPos.x;
      const height = y - startPos.y;
      if (Math.abs(width) > 6 || Math.abs(height) > 6) {
        newShape = {
          id: 'ann-' + Date.now(),
          page: currentPage,
          type: 'circle',
          x: startPos.x,
          y: startPos.y,
          width,
          height,
          color,
        };
      }
    } else if (tool === 'rectangle') {
      const width = x - startPos.x;
      const height = y - startPos.y;
      if (Math.abs(width) > 6 || Math.abs(height) > 6) {
        newShape = {
          id: 'ann-' + Date.now(),
          page: currentPage,
          type: 'rectangle',
          x: startPos.x,
          y: startPos.y,
          width,
          height,
          color,
        };
      }
    } else if (tool === 'underline') {
      const width = x - startPos.x;
      if (Math.abs(width) > 10) {
        newShape = {
          id: 'ann-' + Date.now(),
          page: currentPage,
          type: 'underline',
          x: startPos.x,
          y: startPos.y,
          width,
          color,
        };
      }
    } else if (tool === 'pen' && currentPoints.length > 1) {
      newShape = {
        id: 'ann-' + Date.now(),
        page: currentPage,
        type: 'pen',
        points: currentPoints,
        color,
      };
      setCurrentPoints([]);
    }

    if (newShape) {
      setAnnotations((prev) => [...prev, newShape]);
    } else {
      redrawCanvas();
    }
  };

  const handleAddComment = (e) => {
    e.preventDefault();
    if (!activeCommentPrompt) return;
    const newAnn = {
      id: 'ann-' + Date.now(),
      page: currentPage,
      type: 'comment',
      x: activeCommentPrompt.x,
      y: activeCommentPrompt.y,
      color,
      text: commentText.trim() || 'This is a mistake, please improve.',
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
    const canvas = canvasRef.current;
    let previewUrl = '';
    if (canvas) {
      try {
        previewUrl = canvas.toDataURL('image/png');
      } catch (e) {}
    }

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

  const targetPdfUrl = note?.fileUrl && note.fileUrl !== '#'
    ? (note.fileUrl.startsWith('/uploads') ? `http://localhost:5000${note.fileUrl}` : note.fileUrl)
    : null;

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
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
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
              <div style={{ display: 'flex', backgroundColor: '#1E293B', borderRadius: '8px', padding: '3px' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('studio')}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: activeTab === 'studio' ? '#3B82F6' : 'transparent',
                    color: '#FFFFFF',
                  }}
                >
                  ✏️ Markup Studio
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('original')}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: activeTab === 'original' ? '#3B82F6' : 'transparent',
                    color: '#FFFFFF',
                  }}
                >
                  📄 Raw PDF File
                </button>
              </div>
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

        {/* Toolbar: Markup Tools & Page Switcher */}
        {activeTab === 'studio' && (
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
            {/* Left: Tools */}
            {!readOnly ? (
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
                  title="Undo last mark"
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
                  Clear
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
                  Student Inspection Mode: View teacher&rsquo;s circles, squares, and revision feedback below
                </span>
              </div>
            )}

            {/* Right: Page Navigation & Zoom */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {/* Page Navigator */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', backgroundColor: '#FFFFFF', padding: '2px 6px', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  style={{ background: 'none', border: 'none', cursor: currentPage <= 1 ? 'default' : 'pointer', opacity: currentPage <= 1 ? 0.3 : 1, display: 'flex', alignItems: 'center' }}
                  title="Previous Page"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>chevron_left</span>
                </button>

                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F172A', minWidth: 70, textAlign: 'center' }}>
                  Page {currentPage} of {totalPages}
                </span>

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  style={{ background: 'none', border: 'none', cursor: currentPage >= totalPages ? 'default' : 'pointer', opacity: currentPage >= totalPages ? 0.3 : 1, display: 'flex', alignItems: 'center' }}
                  title="Next Page"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>chevron_right</span>
                </button>
              </div>

              {/* Zoom Controls */}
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
        )}

        {/* Studio Body: Document Canvas + Feedback Sidebar */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden', flexDirection: 'row' }}>
          
          {/* Main Document Scrollport */}
          <div
            style={{
              flex: 1,
              backgroundColor: '#475569',
              overflowY: 'auto',
              overflowX: 'auto',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '24px 16px',
            }}
          >
            {activeTab === 'original' && targetPdfUrl ? (
              <div style={{ width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: '8px', overflow: 'hidden' }}>
                <iframe
                  src={targetPdfUrl}
                  title="Original PDF Document"
                  style={{ width: '100%', height: '100%', border: 'none' }}
                />
              </div>
            ) : (
              /* A4 Collegiate Document Sheet */
              <div
                style={{
                  width: Math.round(760 * zoom),
                  minHeight: Math.round(1020 * zoom),
                  backgroundColor: '#FFFFFF',
                  borderRadius: '6px',
                  boxShadow: '0 12px 35px rgba(0, 0, 0, 0.45)',
                  position: 'relative',
                  overflow: 'hidden',
                  userSelect: 'none',
                  transformOrigin: 'top center',
                  marginBottom: '2rem',
                }}
              >
                {/* Document Header Watermark */}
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

                  {/* Abstract box */}
                  <div style={{ fontSize: '0.8125rem', color: '#334155', backgroundColor: '#F8FAFC', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #E2E8F0', lineHeight: 1.5 }}>
                    <strong>Abstract & Methodology:</strong> {description}
                  </div>
                </div>

                {/* Dynamic Page Content Based on Current Page */}
                <div style={{ padding: '2rem 2.5rem', color: '#1E293B', fontSize: '0.875rem', lineHeight: 1.75 }}>
                  {currentPage === 1 && (
                    <div>
                      <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.5rem' }}>
                        1. System Architecture & Fundamental Formulations
                      </h3>
                      <p>
                        In this module, we formalize the core principles of <strong>{noteTitle}</strong>. Every individual service node operates as an autonomous bounded context with dedicated state isolation. Inter-process communication operates via asynchronous event messaging queues.
                      </p>

                      {/* Formula / Pseudocode Box 1 (Target for circle or square) */}
                      <div style={{ margin: '1rem 0', padding: '1rem', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', fontFamily: 'monospace', fontSize: '0.8125rem' }}>
                        <div style={{ color: '#64748B', fontWeight: 700, marginBottom: 4 }}>// Recurrence Invariant Definition:</div>
                        <div style={{ color: '#0F172A', fontWeight: 600 }}>{'T(n) = 2T(n/2) + O(n log n)  =>  Asymptotic Complexity O(n log^2 n)'}</div>
                        <div style={{ color: '#475569', marginTop: 4 }}>{'Optimal Substructure State: OPT(i, w) = max(OPT(i-1, w), OPT(i-1, w - w_i) + v_i)'}</div>
                      </div>

                      <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', margin: '1.5rem 0 0.5rem' }}>
                        2. Architectural Proofs & Service Discovery Protocols
                      </h3>
                      <p>
                        Consider a cluster of $N$ microservices where each node registers its heartbeat with the consensus coordinator. If network partitioning occurs, the Raft protocol ensures linearizability across active quorum members.
                      </p>

                      {/* Code Block (Target for Underline / Box) */}
                      <div style={{ margin: '1rem 0', padding: '1rem', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '0.8125rem', fontFamily: 'Courier New, monospace' }}>
                        <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>class ServiceRegistry:</div>
                        <div>&nbsp;&nbsp;def register(self, service_id, endpoint):</div>
                        <div>&nbsp;&nbsp;&nbsp;&nbsp;if service_id in self.registry:</div>
                        <div>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;return False  # Duplicate service error</div>
                        <div>&nbsp;&nbsp;&nbsp;&nbsp;self.registry[service_id] = endpoint</div>
                      </div>
                    </div>
                  )}

                  {currentPage === 2 && (
                    <div>
                      <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.5rem' }}>
                        3. Asynchronous Messaging & Circuit Breaker Logic
                      </h3>
                      <p>
                        When handling peak traffic loads, downstream failures cascade rapidly if timeout boundaries are neglected. We implement the Circuit Breaker pattern with three distinct internal states: <em>Closed</em>, <em>Open</em>, and <em>Half-Open</em>.
                      </p>

                      <div style={{ margin: '1.25rem 0', padding: '1.25rem', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '0.8125rem' }}>
                        <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 6 }}>State Transition Matrix:</div>
                        <div>• Closed $\to$ Open: When failure rate exceeds threshold $\tau = 50\%$ over sliding window $W$.</div>
                        <div>• Open $\to$ Half-Open: After reset timeout $\Delta t = 30\text{s}$ expires.</div>
                        <div>• Half-Open $\to$ Closed: Upon consecutive successful trial requests $k \ge 5$.</div>
                      </div>

                      <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', margin: '1.5rem 0 0.5rem' }}>
                        4. Data Consistency & Two-Phase Commit Limitations
                      </h3>
                      <p>
                        Under CAP Theorem constraints, maintaining strict ACID transactions across distributed shards degrades latency. Therefore, Saga execution orchestrators are utilized to enforce eventual consistency.
                      </p>
                    </div>
                  )}

                  {currentPage >= 3 && (
                    <div>
                      <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.5rem' }}>
                        5. Midterm Practice Questions & Solved Scenarios
                      </h3>
                      <p>
                        Review the following verified examination questions and their corresponding step-by-step derivations for midterm preparation.
                      </p>

                      <div style={{ margin: '1rem 0', padding: '1rem', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '0.8125rem' }}>
                        <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>Problem 1: Sharding & Consistent Hashing</div>
                        <p style={{ margin: 0, color: '#475569' }}>
                          Calculate the expected number of keys relocated when adding a new storage node to a ring of size $M = 2^{32}$ with $k = 100$ virtual points per node.
                        </p>
                      </div>

                      <div style={{ marginTop: '2rem', padding: '1rem', backgroundColor: '#EFF6FF', borderRadius: '8px', border: '1px solid #BFDBFE' }}>
                        <strong style={{ color: '#1E40AF' }}>Department Verification Seal Note:</strong>
                        <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: '#1E3A8A' }}>
                          This document has been reviewed for curriculum alignment by authorized university faculty and academic coordinators.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Page Footer */}
                  <div style={{ marginTop: '3rem', paddingTop: '1rem', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', fontSize: '0.6875rem', color: '#94A3B8' }}>
                    <span>UniVibe Collegiate Course Vault • Verified Repository</span>
                    <span>Page {currentPage} of {totalPages}</span>
                  </div>
                </div>

                {/* Transparent Interactive Markup Canvas */}
                <canvas
                  ref={canvasRef}
                  width={760}
                  height={1020}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    cursor: readOnly ? 'default' : tool === 'comment' ? 'cell' : 'crosshair',
                    pointerEvents: readOnly ? 'none' : 'auto',
                  }}
                />

                {/* Comment Placement Prompt Bubble */}
                {activeCommentPrompt && (
                  <div
                    style={{
                      position: 'absolute',
                      left: Math.min(activeCommentPrompt.x, 500),
                      top: Math.min(activeCommentPrompt.y, 900),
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
          <div
            style={{
              width: 330,
              minWidth: 310,
              maxWidth: 350,
              backgroundColor: '#FFFFFF',
              borderLeft: '1px solid #E2E8F0',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '1.25rem',
              overflowY: 'auto',
            }}
          >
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
                    Faculty has highlighted mistakes with <strong>Circles</strong>, <strong>Squares</strong>, and <strong>Underlines</strong>. Review each marked correction below before resubmitting.
                  </span>
                ) : (
                  <span>
                    Click and drag <strong>Circle (गोल)</strong> or <strong>Square (चौकोन)</strong> directly over wrong steps. Pin comments like <em>&quot;This is mistake, improve&quot;</em>.
                  </span>
                )}
              </div>

              {/* List of Marked Mistake Items */}
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 6 }}>
                  Marked Items (Page {currentPage})
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 210, overflowY: 'auto' }}>
                  {pageAnnotations.length === 0 ? (
                    <div style={{ padding: '0.875rem', textAlign: 'center', fontSize: '0.75rem', color: '#94A3B8', backgroundColor: '#F8FAFC', borderRadius: '6px' }}>
                      {readOnly ? 'No markup on this page.' : 'No marks on Page ' + currentPage + '. Use the tools above to circle mistakes.'}
                    </div>
                  ) : (
                    pageAnnotations.map((ann, idx) => (
                      <div
                        key={ann.id || idx}
                        style={{
                          padding: '0.5rem 0.625rem',
                          borderRadius: '6px',
                          backgroundColor: '#FEF2F2',
                          border: '1px solid #FECACA',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.75rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 16, color: ann.color || '#DC2626' }}>
                            {ann.type === 'circle' ? 'radio_button_unchecked' : ann.type === 'rectangle' ? 'crop_square' : ann.type === 'underline' ? 'horizontal_rule' : 'chat_bubble'}
                          </span>
                          <div>
                            <strong style={{ color: '#991B1B' }}>
                              #{idx + 1} {ann.type === 'circle' ? 'Circle Error' : ann.type === 'rectangle' ? 'Square Error' : ann.type === 'underline' ? 'Underline' : 'Comment'}
                            </strong>
                            {ann.text && (
                              <div style={{ color: '#B91C1C', fontSize: '0.6875rem', marginTop: 1 }}>
                                &ldquo;{ann.text}&rdquo;
                              </div>
                            )}
                          </div>
                        </div>

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => setAnnotations((prev) => prev.filter((a) => a.id !== ann.id))}
                            style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: 2 }}
                            title="Remove this mark"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
                          </button>
                        )}
                      </div>
                    ))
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
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onOpenResubmit) onOpenResubmit(note);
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
                    Edit & Resubmit Corrected PDF
                  </button>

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
                    Accept & Grant Seal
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
