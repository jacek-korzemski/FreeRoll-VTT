// @appgraff screen.table-board
import { useState, useEffect, useCallback, useRef, startTransition } from 'react'
import { Sidebar, Grid, DicePanel, BottomPanel, RollSnackbarContainer, AdventurePanel } from './components'
import CombatBoard from './components/organisms/CombatBoard'
import NarrativeBoard from './components/organisms/NarrativeBoard'
import { resolveInitiative, stepInitiative } from './utils/combatInitiative'
import DebugOverlay from './components/atoms/DebugOverlay'
import { 
  createEmptyFog, 
  createRevealedFog, 
  encodeToBase64, 
  decodeFromBase64,
} from './utils/fogBitmap'
import { ASSET_BASE, API_BASE, ENABLE_L5R } from '../config'
import { t } from './lang'
import { getTableItem, removeTableItem, setTableItem } from './utils/tableStorage'
import { normalizeCardLayout } from './utils/narrativeLayout'

function assetListQuery(source, path) {
  const sourceQuery = source === 'global' ? '&source=global' : ''
  const pathQuery = path ? `&path=${encodeURIComponent(path)}` : ''
  return `${sourceQuery}${pathQuery}`
}

const DEBUG_MODE = new URLSearchParams(window.location.search).has('debug')

function normalizeSceneType(type) {
  if (type === 'combat' || type === 'narrative') return type
  return 'tactical'
}

function App() {
  const [scenes, setScenes] = useState([])
  const [bottomPanelTab, setBottomPanelTab] = useState(null)
  const [activeSceneId, setActiveSceneId] = useState(null)
  const [sceneType, setSceneType] = useState('tactical')
  const [cardLayout, setCardLayout] = useState('row')
  const [hideHp, setHideHp] = useState(false)
  const [turn, setTurn] = useState(1)
  const [combatants, setCombatants] = useState([])
  const [initiativeOrder, setInitiativeOrder] = useState([])
  const [initiativeMark, setInitiativeMark] = useState(null)
  const [cards, setCards] = useState([])
  const [background, setBackground] = useState(null)
  const [mapElements, setMapElements] = useState([])
  const [tokens, setTokens] = useState([])
  const [mapPath, setMapPath] = useState('')
  const [mapFolders, setMapFolders] = useState([])
  const [mapFiles, setMapFiles] = useState([])
  const [tokenPath, setTokenPath] = useState('')
  const [tokenFolders, setTokenFolders] = useState([])
  const [tokenFiles, setTokenFiles] = useState([])
  const [mapListLoading, setMapListLoading] = useState(false)
  const [tokenListLoading, setTokenListLoading] = useState(false)
  const [backgroundAssets, setBackgroundAssets] = useState([])
  const [globalBackgroundAssets, setGlobalBackgroundAssets] = useState([])
  const [globalAssets, setGlobalAssets] = useState(false)
  const [mapSource, setMapSource] = useState('table')
  const [tokenSource, setTokenSource] = useState('table')
  const [selectedAsset, setSelectedAsset] = useState(null)
  const [selectedType, setSelectedType] = useState(null)
  const [isEraserActive, setIsEraserActive] = useState(false)  
  const [isMoveToolActive, setIsMoveToolActive] = useState(false)
  const [relocatingMapElement, setRelocatingMapElement] = useState(null)
  const [version, setVersion] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [fogOfWar, setFogOfWar] = useState({ enabled: false, data: null })
  const [fogBitmap, setFogBitmap] = useState(() => createEmptyFog())
  const [fogEditMode, setFogEditMode] = useState(false)
  const [fogRevealMode, setFogRevealMode] = useState(true)
  const [fogBrushSize, setFogBrushSize] = useState(3)
  const [fogGmOpacity, setFogGmOpacity] = useState(false)
  const [dicePanelOpen, setDicePanelOpen] = useState(false)
  const [rollHistory, setRollHistory] = useState([])
  const [rollsHydrated, setRollsHydrated] = useState(false)
  const [pendingL5RRoll, setPendingL5RRoll] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(() => 
    typeof window !== 'undefined' && window.innerWidth >= 576
  )
  const [zoomLevel, setZoomLevel] = useState(1)
  const [pingMode, setPingMode] = useState(false)
  const [pingAnimation, setPingAnimation] = useState(null)
  const [activePing, setActivePing] = useState(null)
  const lastPingTimestampRef = useRef(0)
  const versionRef = useRef(0)
  const activeSceneIdRef = useRef(null)
  const sceneTypeRef = useRef('tactical')
  const combatantsRef = useRef([])
  const initiativeOrderRef = useRef([])
  const initiativeMarkRef = useRef(null)
  const turnRef = useRef(1)
  const initiativeLockRef = useRef(false)
  const fogEditModeRef = useRef(false)
  const pollInFlightRef = useRef(false)
  const gridContainerRef = useRef(null)
  const isInitialMapFetch = useRef(true)
  const isInitialTokenFetch = useRef(true)
  const mapNavigationForwardRef = useRef(false)
  const tokenNavigationForwardRef = useRef(false)
  const [isGameMaster, setIsGameMaster] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const adventureWindow = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('view') === 'adventure'
  const [adventureOpen, setAdventureOpen] = useState(false)
  const [adventureMounted, setAdventureMounted] = useState(false)
  const [apiStatus, setApiStatus] = useState('ok')
  const [apiFlashTrigger, setApiFlashTrigger] = useState(0)
  const [isTokenEraserActive, setIsTokenEraserActive] = useState(false)
  const [sharedCounters, setSharedCounters] = useState([])
  const [handedCards, setHandedCards] = useState([])
  const [serverNow, setServerNow] = useState(null)
  const [ttrpgManager, setTtrpgManager] = useState({
    configured: false,
    baseUrl: null,
    campaignId: null,
  })

  const fogUpdateTimeoutRef = useRef(null)
  const backgroundUpdateTimeoutRef = useRef(null)
  const backgroundRemovedRef = useRef(false)

  versionRef.current = version
  activeSceneIdRef.current = activeSceneId
  sceneTypeRef.current = sceneType
  fogEditModeRef.current = fogEditMode
  combatantsRef.current = combatants
  initiativeOrderRef.current = initiativeOrder
  initiativeMarkRef.current = initiativeMark
  turnRef.current = turn

  // Sprawdź rolę użytkownika na początku
  useEffect(() => {
    // W trybie deweloperskim sprawdź localStorage dla łatwego przełączania roli
    const devGm = localStorage.getItem('dev_gm') === '1'
    const gmParam = devGm ? '&gm=1' : ''
    
    fetch(`${API_BASE}?action=auth${gmParam}`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setIsGameMaster(data.isGameMaster || false)
          setGlobalAssets(!!data.globalAssets)
        }
      })
      .catch(console.error)
      .finally(() => setAuthReady(true))
  }, [])

  useEffect(() => {
    if (!isGameMaster) setAdventureOpen(false)
  }, [isGameMaster])

  const handleToggleAdventure = useCallback(() => {
    setAdventureOpen((prev) => {
      const next = !prev
      if (next) setAdventureMounted(true)
      return next
    })
  }, [])

  const handleOpenAdventureWindow = useCallback(() => {
    const url = new URL(window.location.href)
    url.searchParams.set('view', 'adventure')
    const popup = window.open(
      url.toString(),
      'freeroll-adventure',
      'popup=yes,width=1200,height=800'
    )
    if (popup) popup.opener = null
  }, [])

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 575.98px)')
    const handler = () => {
      if (mq.matches) {
        setSidebarOpen(false)
        setDicePanelOpen(false)
      }
    }
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const handleZoomChange = useCallback((newZoom) => {
    const clamped = Math.max(0.4, Math.min(1.4, newZoom))
    setZoomLevel(Math.round(clamped * 100) / 100)
  }, [])

  const updateSceneState = useCallback((sceneData) => {
    if (!sceneData) return
    const nextType = normalizeSceneType(sceneData.type)
    setSceneType(nextType)
    setCardLayout(normalizeCardLayout(sceneData.cardLayout))
    setHideHp(!!sceneData.hideHp)
    setTurn(Number(sceneData.turn) > 0 ? Number(sceneData.turn) : 1)
    setCombatants(Array.isArray(sceneData.combatants) ? sceneData.combatants : [])
    setInitiativeOrder(Array.isArray(sceneData.initiativeOrder) ? sceneData.initiativeOrder : [])
    setInitiativeMark(typeof sceneData.initiativeMark === 'string' && sceneData.initiativeMark !== ''
      ? sceneData.initiativeMark
      : null)
    setCards(Array.isArray(sceneData.cards) ? sceneData.cards : [])
    setBackground(sceneData.background || null)
    setMapElements(sceneData.mapElements || [])
    setTokens(sceneData.tokens || [])
    setFogOfWar(sceneData.fogOfWar || { enabled: false, data: null })
    setFogBitmap(decodeFromBase64(sceneData.fogOfWar?.data))
    if (nextType !== 'tactical') setFogEditMode(false)
  }, [])

  const handleCountersMutation = useCallback((action, body, data) => {
    if (typeof data.version === 'number') {
      setVersion(data.version)
    }
    if (action === 'counter-add' && data.counter) {
      setSharedCounters((prev) => {
        const rest = prev.filter((c) => c.id !== data.counter.id)
        return [...rest, data.counter]
      })
    } else if (action === 'counter-update' && data.counter) {
      setSharedCounters((prev) => prev.map((c) => (c.id === data.counter.id ? data.counter : c)))
    } else if (action === 'counter-delete' && data.success) {
      const id = body?.id
      if (id) {
        setSharedCounters((prev) => prev.filter((c) => c.id !== id))
      }
    }
  }, [])

  const handleTtrpgStatusChange = useCallback((status, nextVersion) => {
    if (status && typeof status === 'object') {
      setTtrpgManager({
        configured: !!status.configured,
        baseUrl: status.baseUrl ?? null,
        campaignId: status.campaignId ?? null,
      })
    }
    if (typeof nextVersion === 'number') {
      setVersion(nextVersion)
    }
  }, [])

  const handleSendPing = useCallback((x, y) => {
    fetch(`${API_BASE}?action=send-ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ x, y })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setActivePing(data.ping)
          setVersion(data.version)
          setPingMode(false)
        }
      })
      .catch(console.error)
  }, [])

  const handleTogglePing = useCallback(() => {
    const newPingMode = !pingMode
    setPingMode(newPingMode)
    
    if (newPingMode) {
      setSelectedAsset(null)
      setSelectedType(null)
      setIsEraserActive(false)
      setIsMoveToolActive(false)
      setRelocatingMapElement(null)
      setFogEditMode(false)
    }
  }, [pingMode])

  const handleClearPing = useCallback(() => {
    fetch(`${API_BASE}?action=clear-ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setActivePing(null)
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const scrollToPoint = useCallback((cellX, cellY) => {
    if (!gridContainerRef.current) return
    
    const container = gridContainerRef.current
    const cellSize = 64 * zoomLevel
    
    // Oblicz pozycję docelową (środek ekranu na danej komórce)
    const targetX = cellX * cellSize + cellSize / 2 - container.clientWidth / 2
    const targetY = cellY * cellSize + cellSize / 2 - container.clientHeight / 2
    
    // Smooth scroll
    container.scrollTo({
      left: Math.max(0, targetX),
      top: Math.max(0, targetY),
      behavior: 'smooth'
    })
    
    // Pokaż animację pinga
    setPingAnimation({ x: cellX, y: cellY, timestamp: Date.now() })
    
    // Ukryj animację po 2 sekundach
    setTimeout(() => {
      setPingAnimation(null)
    }, 2000)
  }, [zoomLevel])

  const applyPingFromSync = useCallback((ping) => {
    if (ping) {
      setActivePing(ping)
      if (ping.timestamp > lastPingTimestampRef.current) {
        lastPingTimestampRef.current = ping.timestamp
        scrollToPoint(ping.x, ping.y)
      }
    } else {
      setActivePing(null)
    }
  }, [scrollToPoint])
  
  useEffect(() => {
    fetch(API_BASE + '?action=assets', { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setBackgroundAssets(data.backgroundAssets || [])
        }
      })
      .catch(console.error)
  }, [])

  useEffect(() => {
    if (!globalAssets) {
      setMapSource('table')
      setTokenSource('table')
      setGlobalBackgroundAssets([])
      return undefined
    }
    let cancelled = false
    fetch(API_BASE + '?action=assets&source=global', { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (!cancelled && data.success) {
          setGlobalBackgroundAssets(data.backgroundAssets || [])
        }
      })
      .catch(console.error)
    return () => {
      cancelled = true
    }
  }, [globalAssets])

  const refreshBackgroundAssets = useCallback(() => {
    fetch(API_BASE + '?action=assets', { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setBackgroundAssets(data.backgroundAssets || [])
        }
      })
      .catch(console.error)
  }, [])

  useEffect(() => {
    const isForward = mapNavigationForwardRef.current
    if (!isInitialMapFetch.current && isForward) setMapListLoading(true)
    isInitialMapFetch.current = false
    const q = assetListQuery(mapSource, mapPath)
    fetch(`${API_BASE}?action=list-map${q}`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          startTransition(() => {
            setMapFolders(data.folders || [])
            setMapFiles(data.files || [])
          })
        }
        setMapListLoading(false)
      })
      .catch(() => setMapListLoading(false))
  }, [mapPath, mapSource])

  const refreshMapAssets = useCallback(() => {
    const q = assetListQuery(mapSource, mapPath)
    fetch(`${API_BASE}?action=list-map${q}`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          startTransition(() => {
            setMapFolders(data.folders || [])
            setMapFiles(data.files || [])
          })
        }
      })
      .catch(console.error)
  }, [mapPath, mapSource])

  useEffect(() => {
    const isForward = tokenNavigationForwardRef.current
    if (!isInitialTokenFetch.current && isForward) setTokenListLoading(true)
    isInitialTokenFetch.current = false
    const q = assetListQuery(tokenSource, tokenPath)
    fetch(`${API_BASE}?action=list-tokens${q}`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          startTransition(() => {
            setTokenFolders(data.folders || [])
            setTokenFiles(data.files || [])
          })
        }
        setTokenListLoading(false)
      })
      .catch(() => setTokenListLoading(false))
  }, [tokenPath, tokenSource])

  const refreshTokenAssets = useCallback(() => {
    const q = assetListQuery(tokenSource, tokenPath)
    fetch(`${API_BASE}?action=list-tokens${q}`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          startTransition(() => {
            setTokenFolders(data.folders || [])
            setTokenFiles(data.files || [])
          })
        }
      })
      .catch(console.error)
  }, [tokenPath, tokenSource])

  
useEffect(() => {
  fetch(API_BASE + '?action=state', { credentials: 'include' })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        const sync = data.data || {}
        setScenes(sync.scenes || [])
        setActiveSceneId(sync.activeSceneId)
        updateSceneState(sync.scene)
        setVersion(sync.version || 0)
        setSharedCounters(sync.counters || [])
        setHandedCards(Array.isArray(sync.handedCards) ? sync.handedCards : [])
        if (typeof sync.serverNow === 'number') {
          setServerNow(sync.serverNow)
        }
        if (sync.ttrpgManager) {
          setTtrpgManager({
            configured: !!sync.ttrpgManager.configured,
            baseUrl: sync.ttrpgManager.baseUrl ?? null,
            campaignId: sync.ttrpgManager.campaignId ?? null,
          })
        }
        applyPingFromSync(sync.ping ?? null)
        if (Array.isArray(sync.rolls)) {
          setRollHistory(sync.rolls)
          setRollsHydrated(true)
        }
      }
      setIsLoading(false)
    })
    .catch(err => {
      console.error(err)
      setIsLoading(false)
    })
}, [updateSceneState, applyPingFromSync])

  
  useEffect(() => {
    const onSuccess = () => {
      setApiStatus('ok')
      setApiFlashTrigger(t => t + 1)
    }
    const onError = () => {
      setApiStatus('error')
      setApiFlashTrigger(t => t + 1)
    }

    const poll = () => {
      if (pollInFlightRef.current) return
      pollInFlightRef.current = true

      fetch(`${API_BASE}?action=check&version=${versionRef.current}`, { credentials: 'include' })
        .then(res => {
          if (res.status === 204) {
            onSuccess()
            return null
          }
          if (!res.ok) {
            onError()
            return null
          }
          return res.json()
        })
        .then(data => {
          if (!data) return
          if (!data.success) {
            onError()
            return
          }
          onSuccess()
          if (!data.hasChanges || !data.data) return

          const sync = data.data
          if (typeof sync.serverNow === 'number') {
            setServerNow(sync.serverNow)
          }
          if (sync.ttrpgManager && typeof sync.ttrpgManager === 'object') {
            setTtrpgManager({
              configured: !!sync.ttrpgManager.configured,
              baseUrl: sync.ttrpgManager.baseUrl ?? null,
              campaignId: sync.ttrpgManager.campaignId ?? null,
            })
          }
          setScenes(sync.scenes || [])
          if (Array.isArray(sync.counters)) {
            setSharedCounters(sync.counters)
          }
          if (Array.isArray(sync.handedCards)) {
            setHandedCards(sync.handedCards)
          }
          if (sync.activeSceneId !== activeSceneIdRef.current) {
            setActiveSceneId(sync.activeSceneId)
            updateSceneState(sync.scene)
            setSelectedAsset(null)
            setSelectedType(null)
            setIsEraserActive(false)
            setIsMoveToolActive(false)
            setRelocatingMapElement(null)
            setFogEditMode(false)
          } else if (!fogEditModeRef.current) {
            updateSceneState(sync.scene)
          }
          if (typeof sync.version === 'number') {
            setVersion(sync.version)
          }
          applyPingFromSync(sync.ping ?? null)
          if (Array.isArray(sync.rolls)) {
            setRollHistory(sync.rolls)
            setRollsHydrated(true)
          }
        })
        .catch(err => {
          onError()
          console.error(err)
        })
        .finally(() => {
          pollInFlightRef.current = false
        })
    }

    const interval = setInterval(poll, 2000)
    return () => clearInterval(interval)
  }, [updateSceneState, applyPingFromSync])

  const handleFocusScene = useCallback((sceneId) => {
    if (sceneId === activeSceneIdRef.current) return
    fetch(`${API_BASE}?action=focus-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: sceneId })
    })
      .then(res => res.json())
      .then(data => {
        if (!data.success) return
        if (typeof data.version === 'number' && data.version < versionRef.current) return
        setActiveSceneId(sceneId)
        updateSceneState(data.scene)
        setVersion(data.version)
        setSelectedAsset(null)
        setSelectedType(null)
        setIsEraserActive(false)
        setIsMoveToolActive(false)
        setRelocatingMapElement(null)
        setFogEditMode(false)
      })
      .catch(console.error)
  }, [updateSceneState])

  const handleShowToPlayers = useCallback((sceneId) => {
    fetch(`${API_BASE}?action=show-to-players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: sceneId })
    })
      .then(res => res.json())
      .then(data => {
        if (!data.success) return
        if (Array.isArray(data.scenes)) setScenes(data.scenes)
        if (typeof data.version === 'number') setVersion(data.version)
      })
      .catch(console.error)
  }, [])

  const handleUpdateScene = useCallback((sceneId, patch) => {
    if (Object.prototype.hasOwnProperty.call(patch, 'background')) {
      backgroundRemovedRef.current = patch.background == null
      if (backgroundUpdateTimeoutRef.current) {
        clearTimeout(backgroundUpdateTimeoutRef.current)
        backgroundUpdateTimeoutRef.current = null
      }
    }
    fetch(`${API_BASE}?action=update-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: sceneId, ...patch })
    })
      .then(res => res.json())
      .then(data => {
        if (!data.success) return
        if (data.scene) {
          setScenes(prev => prev.map(s => s.id === sceneId ? { ...s, ...data.scene } : s))
        }
        if (sceneId === activeSceneIdRef.current) {
          if (data.scene?.type) setSceneType(normalizeSceneType(data.scene.type))
          if (data.scene && Object.prototype.hasOwnProperty.call(data.scene, 'cardLayout')) {
            setCardLayout(normalizeCardLayout(data.scene.cardLayout))
          }
          if (typeof data.hideHp === 'boolean') setHideHp(data.hideHp)
          if (typeof data.turn === 'number') setTurn(data.turn)
          if (Object.prototype.hasOwnProperty.call(patch, 'background')) {
            backgroundRemovedRef.current = data.background == null
            setBackground(data.background || null)
          }
          if (data.scene?.type && data.scene.type !== 'tactical') setFogEditMode(false)
        }
        if (typeof data.version === 'number') setVersion(data.version)
      })
      .catch(console.error)
  }, [])

  const handleSetTurn = useCallback((nextTurn) => {
    const sceneId = activeSceneIdRef.current
    if (!sceneId) return
    setTurn(nextTurn)
    handleUpdateScene(sceneId, { turn: nextTurn })
  }, [handleUpdateScene])

  const handleCreateScene = useCallback((name) => {
    fetch(`${API_BASE}?action=create-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setScenes(prev => [...prev, data.scene])
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const refreshPapers = useCallback(() => {
    fetch(`${API_BASE}?action=list-papers`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        // Odświeżenie listy po stronie PdfPanel jest trudniejsze bez kontekstu,
        // więc na razie ta funkcja może zostać wykorzystana w przyszłości.
        // Obecnie nie modyfikujemy lokalnego stanu tutaj.
        return data
      })
      .catch(console.error)
  }, [])

  const handleDeleteScene = useCallback((sceneId) => {
    fetch(`${API_BASE}?action=delete-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: sceneId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          if (Array.isArray(data.scenes)) setScenes(data.scenes)
          else setScenes(prev => prev.filter(s => s.id !== sceneId))
          if (sceneId === activeSceneIdRef.current && data.scene) {
            setActiveSceneId(data.activeSceneId)
            updateSceneState(data.scene)
          }
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [updateSceneState])

  const handleRenameScene = useCallback((sceneId, name) => {
    fetch(`${API_BASE}?action=rename-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: sceneId, name })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setScenes(prev => prev.map(s => 
            s.id === sceneId ? { ...s, name } : s
          ))
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleDuplicateScene = useCallback((sceneId) => {
    fetch(`${API_BASE}?action=duplicate-scene`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: sceneId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setScenes(prev => [...prev, data.scene])
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleDiceRoll = useCallback((rollData) => {
    setRollHistory(prev => [{ ...rollData, id: Date.now().toString() }, ...prev].slice(0, 20))
    
    fetch(`${API_BASE}?action=roll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(rollData)
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleClearRollHistory = useCallback(() => {
    if (!confirm(t('dice.clearHistoryConfirm'))) return

    fetch(`${API_BASE}?action=clear-rolls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setRollHistory([])
          if (typeof data.version === 'number') {
            setVersion(data.version)
          }
        }
      })
      .catch(console.error)
  }, [])

  useEffect(() => {
    const handler = (e) => handleDiceRoll(e.detail)
    window.addEventListener('vtt:dice-roll', handler)
    return () => window.removeEventListener('vtt:dice-roll', handler)
  }, [handleDiceRoll])

  // L5R roll requests from character-sheet buttons open the dice panel pre-filled.
  useEffect(() => {
    if (!ENABLE_L5R) return
    const handler = (e) => {
      setPendingL5RRoll({ ...e.detail, token: Date.now() })
      setDicePanelOpen(true)
    }
    window.addEventListener('vtt:l5r-roll', handler)
    return () => window.removeEventListener('vtt:l5r-roll', handler)
  }, [])
  
  const handleSelectAsset = useCallback((asset, type) => {
    setIsEraserActive(false)
    setIsMoveToolActive(false)
    setRelocatingMapElement(null)
    setFogEditMode(false)
    setPingMode(false) 
    
    if (selectedAsset?.id === asset.id && selectedType === type) {
      setSelectedAsset(null)
      setSelectedType(null)
    } else {
      setSelectedAsset(asset)
      setSelectedType(type)
    }
  }, [selectedAsset, selectedType])

  const handleToggleEraser = useCallback(() => {
    setFogEditMode(false)  
    setPingMode(false) 
    
    if (isEraserActive) {
      setIsEraserActive(false)
    } else {
      setIsEraserActive(true)
      setIsMoveToolActive(false)
      setRelocatingMapElement(null)
      setSelectedAsset(null)
      setSelectedType(null)
    }
  }, [isEraserActive])

  const handleToggleMoveTool = useCallback(() => {
    setFogEditMode(false)
    setPingMode(false)

    setIsMoveToolActive(prev => {
      const next = !prev
      if (next) {
        setIsEraserActive(false)
        setIsTokenEraserActive(false)
        setSelectedAsset(null)
        setSelectedType(null)
        setRelocatingMapElement(null)
      }
      return next
    })
  }, [])

  const handleToggleTokenEraser = useCallback(() => {
    setFogEditMode(false)
    setPingMode(false)
    
    setIsTokenEraserActive(prev => {
      const next = !prev
      if (next) {
        setIsEraserActive(false)
        setIsMoveToolActive(false)
        setRelocatingMapElement(null)
        setSelectedAsset(null)
        setSelectedType(null)
      }
      return next
    })
  }, [])

  
  const scheduleBackgroundSave = useCallback((bgConfig) => {
    if (backgroundUpdateTimeoutRef.current) {
      clearTimeout(backgroundUpdateTimeoutRef.current)
    }

    backgroundUpdateTimeoutRef.current = setTimeout(() => {
      // Sprawdź czy tło nie zostało usunięte w międzyczasie
      if (backgroundRemovedRef.current) {
        return // Tło zostało usunięte, nie zapisuj
      }

      fetch(`${API_BASE}?action=set-background`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          src: bgConfig.src,
          name: bgConfig.name,
          width: bgConfig.width,
          height: bgConfig.height,
          offsetX: bgConfig.offsetX ?? 0,
          offsetY: bgConfig.offsetY ?? 0,
          scale: bgConfig.scale ?? 1,
          gridHidden: bgConfig.gridHidden ?? false
        })
      })
        .then(res => res.json())
        .then(data => {
          if (data.success && !backgroundRemovedRef.current) {
            setBackground(data.background)
            setVersion(data.version)
          }
        })
        .catch(console.error)
    }, 5000)
  }, [])

  const handleNudgeBackground = useCallback((dx, dy) => {
    setBackground(prev => {
      if (!prev) return prev
      const next = {
        ...prev,
        offsetX: (prev.offsetX ?? 0) + dx,
        offsetY: (prev.offsetY ?? 0) + dy
      }
      scheduleBackgroundSave(next)
      return next
    })
  }, [scheduleBackgroundSave])

  const handleScaleBackground = useCallback((delta) => {
    setBackground(prev => {
      if (!prev) return prev
      const currentScale = prev.scale ?? 1
      const nextScale = Math.max(0.5, Math.min(3, currentScale + delta))
      const next = {
        ...prev,
        scale: nextScale
      }
      scheduleBackgroundSave(next)
      return next
    })
  }, [scheduleBackgroundSave])

  const handleResetBackgroundPosition = useCallback(() => {
    setBackground(prev => {
      if (!prev) return prev
      const next = {
        ...prev,
        offsetX: 0,
        offsetY: 0
      }
      scheduleBackgroundSave(next)
      return next
    })
  }, [scheduleBackgroundSave])

  const handleResetBackgroundScale = useCallback(() => {
    setBackground(prev => {
      if (!prev) return prev
      const next = {
        ...prev,
        scale: 1
      }
      scheduleBackgroundSave(next)
      return next
    })
  }, [scheduleBackgroundSave])

  const handleResetBackgroundAll = useCallback(() => {
    setBackground(prev => {
      if (!prev) return prev
      const next = {
        ...prev,
        offsetX: 0,
        offsetY: 0,
        scale: 1
      }
      scheduleBackgroundSave(next)
      return next
    })
  }, [scheduleBackgroundSave])

  const handleToggleGridHidden = useCallback(() => {
    setBackground(prev => {
      if (!prev) return prev
      const next = {
        ...prev,
        gridHidden: !prev.gridHidden
      }

      fetch(`${API_BASE}?action=set-background`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          src: next.src,
          name: next.name,
          width: next.width,
          height: next.height,
          offsetX: next.offsetX ?? 0,
          offsetY: next.offsetY ?? 0,
          scale: next.scale ?? 1,
          gridHidden: next.gridHidden
        })
      })
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setBackground(data.background)
            setVersion(data.version)
          }
        })
        .catch(console.error)

      return next
    })
  }, [])

  
  const handleRemoveBackground = useCallback(() => {
    // Ustaw flagę że tło zostało usunięte i anuluj pending updates
    backgroundRemovedRef.current = true
    if (backgroundUpdateTimeoutRef.current) {
      clearTimeout(backgroundUpdateTimeoutRef.current)
      backgroundUpdateTimeoutRef.current = null
    }

    fetch(`${API_BASE}?action=remove-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setBackground(null)
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  
  const isOccupiedByToken = useCallback((x, y) => {
    return tokens.some(token => token.x === x && token.y === y)
  }, [tokens])

  const isOccupiedByMapElement = useCallback((x, y) => {
    return mapElements.some(element => element.x === x && element.y === y)
  }, [mapElements])

  
  const handleDeselectAsset = useCallback(() => {
    setSelectedAsset(null)
    setSelectedType(null)
    setRelocatingMapElement(prev => {
      if (prev) setIsMoveToolActive(true)
      return null
    })
  }, [])

  const handleCancelPlacementAndTools = useCallback(() => {
    setSelectedAsset(null)
    setSelectedType(null)
    setRelocatingMapElement(null)
    setIsMoveToolActive(false)
    setIsEraserActive(false)
    setIsTokenEraserActive(false)
    setPingMode(false)
  }, [])

  const placeAssetAt = useCallback((asset, type, x, y, deselectAfterPlace = false) => {
    const gridLocked = sceneTypeRef.current === 'tactical'
    if (gridLocked && type === 'token' && isOccupiedByToken(x, y)) return Promise.resolve(false)
    if (gridLocked && type === 'map' && isOccupiedByMapElement(x, y)) return Promise.resolve(false)
    const action = type === 'map' ? 'add-map-element' : 'add-token'
    return fetch(`${API_BASE}?action=${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ assetId: asset.id, src: asset.src, x, y })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          if (type === 'map') {
            setMapElements(prev => [...prev, data.element])
          } else {
            setTokens(prev => [...prev, data.token])
          }
          setVersion(data.version)
          if (deselectAfterPlace) {
            setSelectedAsset(null)
            setSelectedType(null)
          }
          return true
        }
        return false
      })
      .catch(err => {
        console.error(err)
        return false
      })
  }, [isOccupiedByToken, isOccupiedByMapElement])

  const handleCellClick = useCallback((x, y) => {
    if (relocatingMapElement) {
      const blocked = mapElements.some(
        (el) => el.id !== relocatingMapElement.id && el.x === x && el.y === y
      )
      if (blocked) return
      const elementId = relocatingMapElement.id
      const originX = relocatingMapElement.x
      const originY = relocatingMapElement.y
      setMapElements(prev => prev.map(el =>
        el.id === elementId ? { ...el, x, y } : el
      ))
      fetch(`${API_BASE}?action=move-map-element`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id: elementId, x, y })
      })
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setVersion(data.version)
            return
          }
          setMapElements(prev => prev.map(el =>
            el.id === elementId ? { ...el, x: originX, y: originY } : el
          ))
        })
        .catch(() => {
          setMapElements(prev => prev.map(el =>
            el.id === elementId ? { ...el, x: originX, y: originY } : el
          ))
        })
      setRelocatingMapElement(null)
      setSelectedAsset(null)
      setSelectedType(null)
      setIsMoveToolActive(true)
      return
    }
    if (isEraserActive || isMoveToolActive) return
    if (!selectedAsset || !selectedType) return
    placeAssetAt(selectedAsset, selectedType, x, y, false)
  }, [relocatingMapElement, mapElements, isEraserActive, isMoveToolActive, selectedAsset, selectedType, placeAssetAt])

  const handleDropOnGrid = useCallback((asset, type, x, y) => {
    placeAssetAt(asset, type, x, y, true)
  }, [placeAssetAt])

  const handleTokenMove = useCallback((tokenId, newX, newY) => {
    const isOccupied = sceneTypeRef.current === 'tactical'
      && tokens.some(t => t.id !== tokenId && t.x === newX && t.y === newY)
    if (isOccupied) return

    setTokens(prev => prev.map(t => 
      t.id === tokenId ? { ...t, x: newX, y: newY } : t
    ))

    fetch(`${API_BASE}?action=move-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: tokenId, x: newX, y: newY })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [tokens])

  const handleTokenUpdate = useCallback((tokenId, updates) => {
    setTokens(prev => prev.map(t => 
      t.id === tokenId ? { ...t, ...updates } : t
    ))

    fetch(`${API_BASE}?action=update-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: tokenId, ...updates })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  
  const handleRemoveMapElement = useCallback((elementId) => {
    fetch(`${API_BASE}?action=remove-map-element`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: elementId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setMapElements(prev => {
            const filtered = prev.filter(e => e.id !== elementId)
            // Automatycznie wyłącz gumkę jeśli usunęliśmy ostatni element
            if (filtered.length === 0 && isEraserActive) {
              setIsEraserActive(false)
            }
            if (filtered.length === 0 && isMoveToolActive) {
              setIsMoveToolActive(false)
            }
            return filtered
          })
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [isEraserActive, isMoveToolActive])

  const handleBeginMapElementMove = useCallback((element) => {
    if (!element?.id) return

    setIsMoveToolActive(false)
    setIsEraserActive(false)
    setFogEditMode(false)
    setPingMode(false)
    setSelectedAsset({
      id: element.assetId,
      src: element.src,
      name: element.name || '',
      scale: element.scale ?? 1,
      rotation: element.rotation ?? 0,
    })
    setSelectedType('map')
    setRelocatingMapElement(element)
  }, [])

  const handleUpdateMapElement = useCallback((elementId, updates) => {
    setMapElements(prev => prev.map(el =>
      el.id === elementId ? { ...el, ...updates } : el
    ))
    setRelocatingMapElement(prev => (
      prev?.id === elementId ? { ...prev, ...updates } : prev
    ))

    fetch(`${API_BASE}?action=update-map-element`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: elementId, ...updates })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) setVersion(data.version)
      })
      .catch(console.error)
  }, [])

  
  const handleRemoveToken = useCallback((tokenId) => {
    fetch(`${API_BASE}?action=remove-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: tokenId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          try {
            removeTableItem(TOKEN_NOTE_STORAGE_PREFIX + tokenId)
          } catch (_) {}
          setTokens(prev => {
            const next = prev.filter(t => t.id !== tokenId)
            if (next.length === 0 && isTokenEraserActive) {
              setIsTokenEraserActive(false)
            }
            return next
          })
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [isTokenEraserActive])

  const TOKEN_NOTE_STORAGE_PREFIX = 'vtt_token_note_'

  const handleAddCombatant = useCallback((payload) => {
    if (!payload?.src) return
    fetch(`${API_BASE}?action=add-combatant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        assetId: payload.assetId || '',
        src: payload.src,
        side: payload.side,
        name: payload.name || '',
        notes: payload.notes || '',
        hp: payload.hp ?? null,
        maxHp: payload.maxHp ?? null,
        x: payload.x,
        y: payload.y,
      })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.combatant) {
          setCombatants(prev => prev.some(c => c.id === data.combatant.id) ? prev : [...prev, data.combatant])
          if (Array.isArray(data.initiativeOrder)) setInitiativeOrder(data.initiativeOrder)
          if (Object.prototype.hasOwnProperty.call(data, 'initiativeMark')) {
            setInitiativeMark(data.initiativeMark || null)
          }
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleUpdateCombatant = useCallback((combatantId, updates) => {
    setCombatants(prev => prev.map(c => c.id === combatantId ? { ...c, ...updates } : c))
    fetch(`${API_BASE}?action=update-combatant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: combatantId, ...updates })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.combatant) {
          setCombatants(prev => prev.map(c => c.id === combatantId ? data.combatant : c))
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleRemoveCombatant = useCallback((combatantId) => {
    fetch(`${API_BASE}?action=remove-combatant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: combatantId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setCombatants(prev => prev.filter(c => c.id !== combatantId))
          if (Array.isArray(data.initiativeOrder)) setInitiativeOrder(data.initiativeOrder)
          if (Object.prototype.hasOwnProperty.call(data, 'initiativeMark')) {
            setInitiativeMark(data.initiativeMark || null)
          }
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleInitiativeStep = useCallback((direction) => {
    if (initiativeLockRef.current) return
    const resolved = resolveInitiative(
      combatantsRef.current,
      initiativeOrderRef.current,
      initiativeMarkRef.current,
    )
    if (resolved.order.length === 0) return
    const snapshot = {
      order: initiativeOrderRef.current,
      mark: initiativeMarkRef.current,
      turn: turnRef.current,
    }
    const stepped = stepInitiative(resolved.order, resolved.mark, snapshot.turn, direction)
    setInitiativeOrder(stepped.order)
    setInitiativeMark(stepped.mark)
    setTurn(stepped.turn)
    initiativeLockRef.current = true
    fetch(`${API_BASE}?action=initiative-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ direction })
    })
      .then(res => res.json())
      .then(data => {
        if (!data.success) {
          setInitiativeOrder(snapshot.order)
          setInitiativeMark(snapshot.mark)
          setTurn(snapshot.turn)
          return
        }
        if (Array.isArray(data.initiativeOrder)) setInitiativeOrder(data.initiativeOrder)
        if (Object.prototype.hasOwnProperty.call(data, 'initiativeMark')) {
          setInitiativeMark(data.initiativeMark || null)
        }
        if (typeof data.turn === 'number') setTurn(data.turn)
        if (typeof data.version === 'number') setVersion(data.version)
      })
      .catch(() => {
        setInitiativeOrder(snapshot.order)
        setInitiativeMark(snapshot.mark)
        setTurn(snapshot.turn)
      })
      .finally(() => {
        initiativeLockRef.current = false
      })
  }, [])

  const handleInitiativeReorder = useCallback((ids) => {
    const snapshot = initiativeOrderRef.current
    setInitiativeOrder(ids)
    fetch(`${API_BASE}?action=initiative-reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ids })
    })
      .then(res => res.json())
      .then(data => {
        if (!data.success) {
          setInitiativeOrder(snapshot)
          return
        }
        if (Array.isArray(data.initiativeOrder)) setInitiativeOrder(data.initiativeOrder)
        if (Object.prototype.hasOwnProperty.call(data, 'initiativeMark')) {
          setInitiativeMark(data.initiativeMark || null)
        }
        if (typeof data.version === 'number') setVersion(data.version)
      })
      .catch(() => setInitiativeOrder(snapshot))
  }, [])

  const applyHandoutResult = useCallback((data) => {
    if (!data?.success) return
    if (Array.isArray(data.handedCards)) setHandedCards(data.handedCards)
    if (typeof data.version === 'number') setVersion(data.version)
    if (data.sceneCard?.id) {
      setCards((prev) => prev.map((card) => (card.id === data.sceneCard.id ? data.sceneCard : card)))
    }
    if (data.removedLibraryId) {
      const removedId = data.removedLibraryId
      setCards((prev) => prev.map((card) => {
        if (card.libraryId !== removedId) return card
        const next = { ...card }
        delete next.libraryId
        return next
      }))
    }
  }, [])

  const handleAddCard = useCallback((card) => {
    fetch(`${API_BASE}?action=add-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        src: card.src,
        title: card.title || '',
        body: card.body || '',
        visible: true,
        ...(card.libraryId ? { libraryId: card.libraryId } : {}),
      })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.card) {
          setCards(prev => [...prev, data.card])
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, [])

  const handleUpdateCard = useCallback((cardId, updates) => {
    setCards(prev => prev.map(card => card.id === cardId ? { ...card, ...updates } : card))
    fetch(`${API_BASE}?action=update-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: cardId, ...updates })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.card) {
          setCards(prev => prev.map(card => card.id === cardId ? data.card : card))
          setVersion(data.version)
        }
        if (data.success && Array.isArray(data.handedCards)) {
          setHandedCards(data.handedCards)
        }
      })
      .catch(console.error)
  }, [])

  const handleReorderCards = useCallback((nextCards) => {
    setCards(nextCards)
    fetch(`${API_BASE}?action=reorder-cards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ ids: nextCards.map(card => card.id) })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) setVersion(data.version)
      })
      .catch(console.error)
  }, [])

  const handleRemoveCard = useCallback((cardId) => {
    fetch(`${API_BASE}?action=remove-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: cardId })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setCards(prev => prev.filter(card => card.id !== cardId))
          setVersion(data.version)
          if (Array.isArray(data.handedCards)) setHandedCards(data.handedCards)
        }
      })
      .catch(console.error)
  }, [])

  const handleToggleHandedCard = useCallback((payload) => {
    fetch(`${API_BASE}?action=hand-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    })
      .then((res) => res.json())
      .then((data) => applyHandoutResult(data))
      .catch(console.error)
  }, [applyHandoutResult])

  const handleSaveCardToLibrary = useCallback((snapshot) => {
    return fetch(`${API_BASE}?action=card-library-save`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardId: snapshot.id,
        src: snapshot.src || '',
        title: snapshot.title || '',
        body: snapshot.body || '',
      }),
    })
      .then((res) => res.json().then((data) => {
        if (!res.ok || !data.success) throw new Error(data.error || 'save failed')
        applyHandoutResult(data)
        return data
      }))
  }, [applyHandoutResult])

  const handleDuplicateToken = useCallback((token) => {
    const step = 1
    const candidates = [
      { x: token.x + step, y: token.y },
      { x: token.x - step, y: token.y },
      { x: token.x, y: token.y + step },
      { x: token.x, y: token.y - step }
    ]
    const free = candidates.find(({ x, y }) => !isOccupiedByToken(x, y))
    if (!free) {
      return
    }
    fetch(`${API_BASE}?action=add-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        assetId: token.assetId,
        src: token.src,
        x: free.x,
        y: free.y
      })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.token) {
          setTokens(prev => [...prev, data.token])
          setVersion(data.version)
          try {
            const raw = getTableItem(TOKEN_NOTE_STORAGE_PREFIX + token.id)
            if (raw) {
              setTableItem(TOKEN_NOTE_STORAGE_PREFIX + data.token.id, raw)
            }
          } catch (_) {}
          const updates = {}
          if (token.size != null) updates.size = token.size
          if (token.upperLabel != null) updates.upperLabel = token.upperLabel
          if (token.lowerLabel != null) updates.lowerLabel = token.lowerLabel
          if (Object.keys(updates).length > 0) {
            fetch(`${API_BASE}?action=update-token`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ id: data.token.id, ...updates })
            })
              .then(r => r.json())
              .then(d => {
                if (d.success) {
                  setVersion(d.version)
                  setTokens(prev => prev.map(t => t.id === data.token.id ? { ...t, ...updates } : t))
                }
              })
              .catch(console.error)
          }
        }
      })
      .catch(console.error)
  }, [isOccupiedByToken])

  
  const handleClear = useCallback(() => {
    if (!confirm(t('sidebar.clearMapConfirm'))) return

    fetch(`${API_BASE}?action=clear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          try {
            tokens.forEach(token => removeTableItem(TOKEN_NOTE_STORAGE_PREFIX + token.id))
          } catch (_) {}
          setBackground(null)
          setMapElements([])
          setTokens([])
          setCombatants([])
          setCards([])
          setVersion(data.version)
          setSelectedAsset(null)
          setSelectedType(null)
          setIsEraserActive(false)
          setIsMoveToolActive(false)
          setRelocatingMapElement(null)
          setFogEditMode(false)
          setFogBitmap(createEmptyFog())
        }
      })
      .catch(console.error)
  }, [tokens])

  const handleToggleFog = useCallback((enabled) => {
    fetch(`${API_BASE}?action=toggle-fog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ enabled })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setFogOfWar(prev => ({ ...prev, enabled: data.enabled }))
          setVersion(data.version)
        }
      })
      .catch(console.error)
  }, []);

  const handleFogBitmapChange = useCallback((newBitmap) => {
  setFogBitmap(newBitmap)
  
  
  if (fogUpdateTimeoutRef.current) {
    clearTimeout(fogUpdateTimeoutRef.current)
  }
  
  fogUpdateTimeoutRef.current = setTimeout(() => {
    const base64 = encodeToBase64(newBitmap)
    fetch(`${API_BASE}?action=update-fog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ data: base64 })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setVersion(data.version)
        }
      })
      .catch(console.error)
    }, 300)
  }, []);

  const handleFogRevealAll = useCallback(() => {
    const newBitmap = createRevealedFog()
    handleFogBitmapChange(newBitmap)
  }, [handleFogBitmapChange])

  const handleFogHideAll = useCallback(() => {
    const newBitmap = createEmptyFog()
    handleFogBitmapChange(newBitmap)
  }, [handleFogBitmapChange])

  
  const handleToggleFogEdit = useCallback(() => {
    const newEditMode = !fogEditMode
    setFogEditMode(newEditMode)
    setPingMode(false) 
    
    
    if (newEditMode) {
      setSelectedAsset(null)
      setSelectedType(null)
      setIsEraserActive(false)
      setIsMoveToolActive(false)
      setRelocatingMapElement(null)
    }
  }, [fogEditMode])

  
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        handleDeselectAsset()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [handleDeselectAsset])

  useEffect(() => {
    const preventSelection = (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('.grid-container')) {
        e.preventDefault()
      }
    }
    
    document.addEventListener('selectstart', preventSelection)
    return () => document.removeEventListener('selectstart', preventSelection)
  }, [])

  useEffect(() => {
    return () => {
      if (fogUpdateTimeoutRef.current) {
        clearTimeout(fogUpdateTimeoutRef.current)
      }
      if (backgroundUpdateTimeoutRef.current) {
        clearTimeout(backgroundUpdateTimeoutRef.current)
      }
    }
  }, [])

  if (isLoading || (adventureWindow && !authReady)) {
    return <div className="loading">{t('app.loading')}</div>
  }

  if (adventureWindow && isGameMaster) {
    return (
      <div className="app app--adventure-window">
        <AdventurePanel
          apiBase={API_BASE}
          assetBase={ASSET_BASE}
          selectedAsset={null}
          selectedType={null}
          onAssetsChanged={refreshMapAssets}
        />
      </div>
    )
  }

  return (
    <div className={`app app--scene-${sceneType || 'tactical'}${adventureOpen ? ' app--adventure' : ''}`}>
      {/* Toggle sidebar button */}
      <button 
        className={`sidebar-toggle ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(prev => !prev)}
        title={sidebarOpen ? 'Zwiń panel' : 'Rozwiń panel'}
      >
        {sidebarOpen ? '◀' : '▶'}
      </button>

      <Sidebar
        isOpen={sidebarOpen}
        isGameMaster={isGameMaster}
        apiStatus={apiStatus}
        apiFlashTrigger={apiFlashTrigger}
        mapPath={mapPath}
        mapFolders={mapFolders}
        mapFiles={mapFiles}
        mapListLoading={mapListLoading}
        mapNavigationForwardRef={mapNavigationForwardRef}
        onMapPathChange={(newPath) => {
          const prevSegs = (mapPath || '').split('/').filter(Boolean).length
          const newSegs = (newPath || '').split('/').filter(Boolean).length
          mapNavigationForwardRef.current = newSegs > prevSegs
          setMapPath(newPath)
        }}
        mapSource={mapSource}
        onMapSourceChange={(next) => {
          mapNavigationForwardRef.current = false
          setMapPath('')
          setMapSource(next === 'global' ? 'global' : 'table')
        }}
        tokenPath={tokenPath}
        tokenFolders={tokenFolders}
        tokenFiles={tokenFiles}
        tokenListLoading={tokenListLoading}
        tokenNavigationForwardRef={tokenNavigationForwardRef}
        onTokenPathChange={(newPath) => {
          const prevSegs = (tokenPath || '').split('/').filter(Boolean).length
          const newSegs = (newPath || '').split('/').filter(Boolean).length
          tokenNavigationForwardRef.current = newSegs > prevSegs
          setTokenPath(newPath)
        }}
        tokenSource={tokenSource}
        onTokenSourceChange={(next) => {
          tokenNavigationForwardRef.current = false
          setTokenPath('')
          setTokenSource(next === 'global' ? 'global' : 'table')
        }}
        backgroundAssets={backgroundAssets}
        globalBackgroundAssets={globalBackgroundAssets}
        globalAssets={globalAssets}
        currentBackground={background}
        selectedAsset={selectedAsset}
        selectedType={selectedType}
        isEraserActive={isEraserActive}
        hasMapElements={mapElements.length > 0}
        isMoveToolActive={isMoveToolActive}
        onToggleMoveTool={handleToggleMoveTool}
        isTokenEraserActive={isTokenEraserActive}
        hasTokens={tokens.length > 0}
        fogOfWar={fogOfWar}
        fogEditMode={fogEditMode}
        fogRevealMode={fogRevealMode}
        fogBrushSize={fogBrushSize}
        fogGmOpacity={fogGmOpacity}
        onToggleFog={handleToggleFog}
        onToggleFogEdit={handleToggleFogEdit}
        onSetFogRevealMode={setFogRevealMode}
        onSetFogBrushSize={setFogBrushSize}
        onSetFogGmOpacity={setFogGmOpacity}
        onFogRevealAll={handleFogRevealAll}
        onFogHideAll={handleFogHideAll}
        onSelectAsset={handleSelectAsset}
        onToggleEraser={handleToggleEraser}
        onToggleTokenEraser={handleToggleTokenEraser}
        onRemoveBackground={handleRemoveBackground}
        onNudgeBackground={handleNudgeBackground}
        onScaleBackground={handleScaleBackground}
        onResetBackgroundPosition={handleResetBackgroundPosition}
        onResetBackgroundScale={handleResetBackgroundScale}
        onResetBackgroundAll={handleResetBackgroundAll}
        onToggleGridHidden={handleToggleGridHidden}
        onClear={handleClear}
        basePath={ASSET_BASE}
        zoomLevel={zoomLevel}
        onZoomChange={handleZoomChange}
        scenes={scenes}
        activeSceneId={activeSceneId}
        sceneType={sceneType}
        hideHp={hideHp}
        onFocusScene={handleFocusScene}
        onShowToPlayers={handleShowToPlayers}
        onCreateScene={handleCreateScene}
        onDeleteScene={handleDeleteScene}
        onRenameScene={handleRenameScene}
        onDuplicateScene={handleDuplicateScene}
        onUpdateScene={handleUpdateScene}
        pingMode={pingMode}
        onTogglePing={handleTogglePing}
        activePing={activePing}
        onClearPing={handleClearPing}
        onDeselectAsset={handleDeselectAsset}
        onRefreshMapAssets={refreshMapAssets}
        onRefreshTokenAssets={refreshTokenAssets}
        onRefreshBackgroundAssets={refreshBackgroundAssets}
        onRefreshPapers={refreshPapers}
        adventureOpen={adventureOpen}
        onToggleAdventure={handleToggleAdventure}
        onOpenAdventureWindow={handleOpenAdventureWindow}
      />
      
      <main className="main-content">
        <div className={`grid-host${adventureOpen ? ' grid-host--hidden' : ''}`} aria-hidden={adventureOpen || undefined}>
        {sceneType === 'combat' ? (
          <CombatBoard
            combatants={combatants}
            hideHp={hideHp}
            background={background}
            turn={turn}
            initiativeOrder={resolveInitiative(combatants, initiativeOrder, initiativeMark).order}
            isGameMaster={isGameMaster}
            basePath={ASSET_BASE}
            onAdd={handleAddCombatant}
            onUpdate={handleUpdateCombatant}
            onRemove={handleRemoveCombatant}
            onSetTurn={handleSetTurn}
            onStep={handleInitiativeStep}
            onReorder={handleInitiativeReorder}
          />
        ) : sceneType === 'narrative' ? (
          <NarrativeBoard
            cards={cards}
            layout={cardLayout}
            background={background}
            isGameMaster={isGameMaster}
            selectedAsset={selectedAsset}
            selectedType={selectedType}
            basePath={ASSET_BASE}
            globalAssets={globalAssets}
            sceneId={activeSceneId}
            handedCards={handedCards}
            onAdd={handleAddCard}
            onUpdate={handleUpdateCard}
            onRemove={handleRemoveCard}
            onReorder={handleReorderCards}
            onSave={handleSaveCardToLibrary}
            onToggleHand={handleToggleHandedCard}
            onLibraryChanged={applyHandoutResult}
          />
        ) : (
        <Grid
          ref={gridContainerRef}
          isGameMaster={isGameMaster}
          background={background}
          mapElements={mapElements}
          tokens={tokens}
          selectedAsset={selectedAsset}
          selectedType={selectedType}
          isEraserActive={isEraserActive}
          isMoveToolActive={isMoveToolActive}
          isTokenEraserActive={isTokenEraserActive}
          fogBitmap={fogBitmap}
          fogEnabled={fogOfWar.enabled}
          fogEditMode={fogEditMode}
          fogRevealMode={fogRevealMode}
          fogBrushSize={fogBrushSize}
          fogGmOpacity={fogGmOpacity}
          onFogBitmapChange={handleFogBitmapChange}
          onCellClick={handleCellClick}
          onTokenMove={handleTokenMove}
          onTokenUpdate={handleTokenUpdate}
          onRemoveMapElement={handleRemoveMapElement}
          onUpdateMapElement={handleUpdateMapElement}
          onBeginMapElementMove={handleBeginMapElementMove}
          relocatingMapElementId={relocatingMapElement?.id || null}
          onRemoveToken={handleRemoveToken}
          onDuplicateToken={handleDuplicateToken}
          onDropPlace={handleDropOnGrid}
          onDeselectPlacement={handleCancelPlacementAndTools}
          basePath={ASSET_BASE}
          zoomLevel={zoomLevel}
          pingMode={pingMode}
          pingAnimation={pingAnimation}
          onSendPing={handleSendPing}
        />
        )}
        </div>
        {adventureMounted && isGameMaster && (
          <div className={`adventure-host${adventureOpen ? '' : ' adventure-host--hidden'}`}>
            <AdventurePanel
              apiBase={API_BASE}
              assetBase={ASSET_BASE}
              selectedAsset={selectedAsset}
              selectedType={selectedType}
              onAssetsChanged={refreshMapAssets}
            />
          </div>
        )}
      </main>

      <DicePanel
        isOpen={dicePanelOpen}
        onToggle={() => setDicePanelOpen(prev => !prev)}
        rollHistory={rollHistory}
        onRoll={handleDiceRoll}
        pendingL5RRoll={pendingL5RRoll}
        onL5RRollConsumed={() => setPendingL5RRoll(null)}
        isGameMaster={isGameMaster}
        onClearHistory={handleClearRollHistory}
      />

      <RollSnackbarContainer
        rollHistory={rollHistory}
        dicePanelOpen={dicePanelOpen}
        rollsHydrated={rollsHydrated}
      />

      <BottomPanel
        activeTab={bottomPanelTab}
        onTabChange={setBottomPanelTab}
        sharedCounters={sharedCounters}
        handedCards={handedCards}
        assetBase={ASSET_BASE}
        serverNow={serverNow}
        isGameMaster={isGameMaster}
        apiBase={API_BASE}
        onCountersMutation={handleCountersMutation}
        ttrpgManager={ttrpgManager}
        onTtrpgStatusChange={handleTtrpgStatusChange}
      />

      {DEBUG_MODE && <DebugOverlay />}
    </div>
  )
}

export default App