import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const INSPECTION_PHASES = ['start', 'middle', 'end']

function App() {
  const [products, setProducts] = useState([])
  const [newProductName, setNewProductName] = useState('')
  const [editingProductId, setEditingProductId] = useState(null)
  const [editingProductName, setEditingProductName] = useState('')

  const [selectedProductId, setSelectedProductId] = useState('')
  const [newCheckpointName, setNewCheckpointName] = useState('')
  const [editingCheckpointId, setEditingCheckpointId] = useState(null)
  const [editingCheckpointName, setEditingCheckpointName] = useState('')

  const [inspectionProductId, setInspectionProductId] = useState('')
  const [inspectionDate, setInspectionDate] = useState('')
  const [inspectionPhase, setInspectionPhase] = useState('')
  const [measurements, setMeasurements] = useState({})
  const [inspectionRecords, setInspectionRecords] = useState([])
  const [activeInputIndex, setActiveInputIndex] = useState(0)
  const [isVoiceListening, setIsVoiceListening] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const recognitionRef = useRef(null)
  const shouldKeepListeningRef = useRef(false)
  const inputRefs = useRef({})
  const activeInputIndexRef = useRef(0)
  const inspectionPhaseRef = useRef('')
  const inspectionProductRef = useRef(null)

  const SpeechRecognitionApi =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null
  const isVoiceSupported = Boolean(SpeechRecognitionApi)

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId),
    [products, selectedProductId],
  )

  const inspectionProduct = useMemo(
    () => products.find((product) => product.id === inspectionProductId),
    [products, inspectionProductId],
  )

  const filledPhaseSet = useMemo(() => {
    if (!inspectionProductId || !inspectionDate) return new Set()
    const filledPhases = inspectionRecords
      .filter(
        (record) =>
          record.productId === inspectionProductId &&
          record.inspectionDate === inspectionDate,
      )
      .map((record) => record.phase)
    return new Set(filledPhases)
  }, [inspectionRecords, inspectionDate, inspectionProductId])

  const isSelectedPhaseFilled = inspectionPhase
    ? filledPhaseSet.has(inspectionPhase)
    : false

  const handleAddProduct = () => {
    const name = newProductName.trim()
    if (!name) return

    const newProduct = {
      id: crypto.randomUUID(),
      name,
      checkpoints: [],
    }

    setProducts((prev) => [...prev, newProduct])
    setNewProductName('')
  }

  const handleDeleteProduct = (productId) => {
    setProducts((prev) => prev.filter((product) => product.id !== productId))

    if (selectedProductId === productId) {
      setSelectedProductId('')
      setEditingCheckpointId(null)
      setEditingCheckpointName('')
      setNewCheckpointName('')
    }

    if (inspectionProductId === productId) {
      setInspectionProductId('')
      setInspectionDate('')
      setInspectionPhase('')
      setMeasurements({})
      setActiveInputIndex(0)
    }
  }

  const handleStartEditProduct = (product) => {
    setEditingProductId(product.id)
    setEditingProductName(product.name)
  }

  const handleSaveEditProduct = () => {
    const name = editingProductName.trim()
    if (!name || !editingProductId) return

    setProducts((prev) =>
      prev.map((product) =>
        product.id === editingProductId ? { ...product, name } : product,
      ),
    )

    setEditingProductId(null)
    setEditingProductName('')
  }

  const handleCancelEditProduct = () => {
    setEditingProductId(null)
    setEditingProductName('')
  }

  const handleAddCheckpoint = () => {
    const name = newCheckpointName.trim()
    if (!name || !selectedProductId) return

    setProducts((prev) =>
      prev.map((product) => {
        if (product.id !== selectedProductId) return product
        return {
          ...product,
          checkpoints: [
            ...product.checkpoints,
            { id: crypto.randomUUID(), name },
          ],
        }
      }),
    )
    setNewCheckpointName('')
  }

  const handleDeleteCheckpoint = (checkpointId) => {
    if (!selectedProductId) return

    setProducts((prev) =>
      prev.map((product) => {
        if (product.id !== selectedProductId) return product
        return {
          ...product,
          checkpoints: product.checkpoints.filter(
            (checkpoint) => checkpoint.id !== checkpointId,
          ),
        }
      }),
    )

    setMeasurements((prev) => {
      const next = { ...prev }
      delete next[checkpointId]
      return next
    })

    delete inputRefs.current[checkpointId]
  }

  const handleStartEditCheckpoint = (checkpoint) => {
    setEditingCheckpointId(checkpoint.id)
    setEditingCheckpointName(checkpoint.name)
  }

  const handleSaveEditCheckpoint = () => {
    const name = editingCheckpointName.trim()
    if (!name || !selectedProductId || !editingCheckpointId) return

    setProducts((prev) =>
      prev.map((product) => {
        if (product.id !== selectedProductId) return product
        return {
          ...product,
          checkpoints: product.checkpoints.map((checkpoint) =>
            checkpoint.id === editingCheckpointId
              ? { ...checkpoint, name }
              : checkpoint,
          ),
        }
      }),
    )

    setEditingCheckpointId(null)
    setEditingCheckpointName('')
  }

  const handleCancelEditCheckpoint = () => {
    setEditingCheckpointId(null)
    setEditingCheckpointName('')
  }

  const handleChangeMeasurement = (checkpointId, phase, value) => {
    setMeasurements((prev) => ({
      ...prev,
      [checkpointId]: {
        ...prev[checkpointId],
        [phase]: value,
      },
    }))
  }

  const resetInspectionDraft = () => {
    setMeasurements({})
    setActiveInputIndex(0)
    handleStopVoiceInput()
  }

  const handleStopVoiceInput = () => {
    shouldKeepListeningRef.current = false
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
    }
    setIsVoiceListening(false)
  }

  const handleStartVoiceInput = () => {
    if (!isVoiceSupported) {
      setVoiceError('Browser tidak mendukung input suara.')
      return
    }
    if (!inspectionProduct || !inspectionPhase) {
      setVoiceError('Pilih product dan fase inspection dulu.')
      return
    }
    if (isSelectedPhaseFilled) {
      setVoiceError('Fase ini sudah terisi untuk tanggal tersebut.')
      return
    }

    setVoiceError('')
    handleStopVoiceInput()
    shouldKeepListeningRef.current = true

    const recognition = new SpeechRecognitionApi()
    recognition.lang = 'id-ID'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.maxAlternatives = 1

    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (!event.results[i].isFinal) continue
        const transcript = event.results[i][0]?.transcript?.trim() ?? ''
        if (!transcript) continue
        if (transcript.toLowerCase() === 'next') {
          setActiveInputIndex((prev) => {
            if (!inspectionProductRef.current) return prev
            const nextIndex = Math.min(
              prev + 1,
              inspectionProductRef.current.checkpoints.length - 1,
            )
            return nextIndex
          })
          continue
        }

        const phase = inspectionPhaseRef.current
        const inspection = inspectionProductRef.current
        const cursorIndex = activeInputIndexRef.current
        const checkpoint = inspection?.checkpoints?.[cursorIndex]
        if (!checkpoint) continue
        handleChangeMeasurement(checkpoint.id, phase, transcript)
      }
    }

    recognition.onerror = () => {
      setVoiceError('Gagal membaca suara. Silakan ulangi.')
    }

    recognition.onend = () => {
      recognitionRef.current = null
      if (!shouldKeepListeningRef.current) {
        setIsVoiceListening(false)
        return
      }
      try {
        recognition.start()
        recognitionRef.current = recognition
      } catch {
        setIsVoiceListening(false)
        shouldKeepListeningRef.current = false
      }
    }

    recognitionRef.current = recognition
    setIsVoiceListening(true)
    recognition.start()
  }

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
    }
  }, [])

  useEffect(() => {
    activeInputIndexRef.current = activeInputIndex
  }, [activeInputIndex])

  useEffect(() => {
    inspectionPhaseRef.current = inspectionPhase
  }, [inspectionPhase])

  useEffect(() => {
    inspectionProductRef.current = inspectionProduct
  }, [inspectionProduct])

  useEffect(() => {
    if (!inspectionProduct || inspectionProduct.checkpoints.length === 0) return
    const checkpoint = inspectionProduct.checkpoints[activeInputIndex]
    if (!checkpoint) return
    const input = inputRefs.current[checkpoint.id]
    if (input) input.focus()
  }, [activeInputIndex, inspectionProduct, inspectionPhase])

  const handleSaveInspection = () => {
    if (!inspectionProduct || !inspectionDate || !inspectionPhase) return
    if (filledPhaseSet.has(inspectionPhase)) return

    const checkpointsData = inspectionProduct.checkpoints.map((checkpoint) => ({
      checkpointId: checkpoint.id,
      checkpointName: checkpoint.name,
      value: measurements[checkpoint.id]?.[inspectionPhase] ?? '',
    }))

    const newInspection = {
      id: crypto.randomUUID(),
      productId: inspectionProduct.id,
      productName: inspectionProduct.name,
      inspectionDate,
      phase: inspectionPhase,
      checkpointsData,
    }

    setInspectionRecords((prev) => [newInspection, ...prev])
    setMeasurements({})
    setActiveInputIndex(0)
  }

  return (
    <main className="app">
      <h1>Checksheet QC</h1>

      <section className="panel">
        <h2>Master Product - CRUD</h2>
        <div className="row">
          <input
            type="text"
            placeholder="Nama product"
            value={newProductName}
            onChange={(event) => setNewProductName(event.target.value)}
          />
          <button type="button" onClick={handleAddProduct}>
            Tambah Product
          </button>
        </div>

        {products.length === 0 ? (
          <p className="empty">Belum ada master product.</p>
        ) : (
          <ul className="list">
            {products.map((product) => (
              <li key={product.id} className="item">
                {editingProductId === product.id ? (
                  <div className="row">
                    <input
                      type="text"
                      value={editingProductName}
                      onChange={(event) =>
                        setEditingProductName(event.target.value)
                      }
                    />
                    <button type="button" onClick={handleSaveEditProduct}>
                      Simpan
                    </button>
                    <button type="button" onClick={handleCancelEditProduct}>
                      Batal
                    </button>
                  </div>
                ) : (
                  <div className="row between">
                    <button
                      type="button"
                      className={
                        selectedProductId === product.id ? 'link active' : 'link'
                      }
                      onClick={() => setSelectedProductId(product.id)}
                    >
                      {product.name}
                    </button>
                    <div className="row">
                      <button
                        type="button"
                        onClick={() => handleStartEditProduct(product)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product.id)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Checkpoint - CRUD (berdasarkan product)</h2>
        <div className="row">
          <label htmlFor="product-select">Pilih Product:</label>
          <select
            id="product-select"
            value={selectedProductId}
            onChange={(event) => setSelectedProductId(event.target.value)}
          >
            <option value="">-- pilih --</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </div>

        {!selectedProduct ? (
          <p className="empty">Pilih product dulu untuk mengelola checkpoint.</p>
        ) : (
          <>
            <div className="row">
              <input
                type="text"
                placeholder={`Checkpoint untuk ${selectedProduct.name}`}
                value={newCheckpointName}
                onChange={(event) => setNewCheckpointName(event.target.value)}
              />
              <button type="button" onClick={handleAddCheckpoint}>
                Tambah Checkpoint
              </button>
            </div>
            {selectedProduct.checkpoints.length === 0 ? (
              <p className="empty">Belum ada checkpoint.</p>
            ) : (
              <ul className="list">
                {selectedProduct.checkpoints.map((checkpoint) => (
                  <li key={checkpoint.id} className="item">
                    {editingCheckpointId === checkpoint.id ? (
                      <div className="row">
                        <input
                          type="text"
                          value={editingCheckpointName}
                          onChange={(event) =>
                            setEditingCheckpointName(event.target.value)
                          }
                        />
                        <button type="button" onClick={handleSaveEditCheckpoint}>
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEditCheckpoint}
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="row between">
                        <span>{checkpoint.name}</span>
                        <div className="row">
                          <button
                            type="button"
                            onClick={() => handleStartEditCheckpoint(checkpoint)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCheckpoint(checkpoint.id)}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="panel">
        <h2>Form Inspection</h2>
        <p className="empty">
          Mode inspection sekarang per sesi. Pilih fase Start/Middle/End dulu,
          lalu isi checkpoint satu per satu.
        </p>
        {!isVoiceSupported && (
          <p className="error">
            Browser ini belum mendukung fitur voice input (Speech Recognition).
          </p>
        )}
        {voiceError && <p className="error">{voiceError}</p>}
        <div className="row">
          <label htmlFor="inspection-product">Product:</label>
          <select
            id="inspection-product"
            value={inspectionProductId}
            onChange={(event) => {
              setInspectionProductId(event.target.value)
              resetInspectionDraft()
            }}
          >
            <option value="">-- pilih --</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>

          <label htmlFor="inspection-date">Tanggal:</label>
          <input
            id="inspection-date"
            type="date"
            value={inspectionDate}
            onChange={(event) => {
              setInspectionDate(event.target.value)
              resetInspectionDraft()
            }}
          />

          <label htmlFor="inspection-phase">Fase:</label>
          <select
            id="inspection-phase"
            value={inspectionPhase}
            onChange={(event) => {
              setInspectionPhase(event.target.value)
              resetInspectionDraft()
            }}
          >
            <option value="">-- pilih fase --</option>
            {INSPECTION_PHASES.map((phase) => (
              <option
                key={phase}
                value={phase}
                disabled={filledPhaseSet.has(phase)}
              >
                {phase.toUpperCase()}
                {filledPhaseSet.has(phase) ? ' (sudah terisi)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={isVoiceListening ? 'mic active-mic' : 'mic'}
            onClick={() => {
              if (isVoiceListening) {
                handleStopVoiceInput()
                return
              }
              handleStartVoiceInput()
            }}
            disabled={!inspectionPhase || isSelectedPhaseFilled}
          >
            {isVoiceListening ? 'Stop Mic' : 'Start Mic'}
          </button>
        </div>
        <p className="empty">
          Voice command: ucapkan nilai lalu ucapkan <strong>next</strong> untuk
          pindah ke checkpoint berikutnya.
        </p>
        {isSelectedPhaseFilled && (
          <p className="error">
            Fase {inspectionPhase.toUpperCase()} untuk product dan tanggal ini
            sudah terisi, jadi tidak bisa diinput ulang.
          </p>
        )}

        {!inspectionProduct ? (
          <p className="empty">Pilih product untuk mulai input inspection.</p>
        ) : inspectionProduct.checkpoints.length === 0 ? (
          <p className="empty">
            Product ini belum punya checkpoint. Tambahkan checkpoint dulu.
          </p>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Checkpoint</th>
                    <th>{inspectionPhase ? inspectionPhase.toUpperCase() : '-'}</th>
                  </tr>
                </thead>
                <tbody>
                  {inspectionProduct.checkpoints.map((checkpoint, index) => (
                    <tr key={checkpoint.id}>
                      <td>{checkpoint.name}</td>
                      <td>
                        <input
                          ref={(element) => {
                            inputRefs.current[checkpoint.id] = element
                          }}
                          className={index === activeInputIndex ? 'active-input' : ''}
                          type="text"
                          value={
                            inspectionPhase
                              ? measurements[checkpoint.id]?.[inspectionPhase] ?? ''
                              : ''
                          }
                          onFocus={() => setActiveInputIndex(index)}
                          onChange={(event) => {
                            if (!inspectionPhase) return
                            handleChangeMeasurement(
                              checkpoint.id,
                              inspectionPhase,
                              event.target.value,
                            )
                          }}
                          disabled={!inspectionPhase || isSelectedPhaseFilled}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={handleSaveInspection}
              disabled={!inspectionPhase || isSelectedPhaseFilled}
            >
              Simpan Inspection
            </button>
          </>
        )}
      </section>

      <section className="panel">
        <h2>Riwayat Inspection</h2>
        {inspectionRecords.length === 0 ? (
          <p className="empty">Belum ada data inspection tersimpan.</p>
        ) : (
          <ul className="list">
            {inspectionRecords.map((record) => (
              <li key={record.id} className="item">
                <p>
                  <strong>{record.productName}</strong> - {record.inspectionDate}
                </p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Fase</th>
                        <th>Checkpoint</th>
                        <th>Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {record.checkpointsData.map((checkpoint) => (
                        <tr key={checkpoint.checkpointId}>
                          <td>{record.phase.toUpperCase()}</td>
                          <td>{checkpoint.checkpointName}</td>
                          <td>{checkpoint.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

export default App
