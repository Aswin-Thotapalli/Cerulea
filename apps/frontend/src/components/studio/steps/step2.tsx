'use client';

import React, { useEffect, useMemo, useState } from "react";
import {
  Box, Stack, Paper, Typography, TextField, Button, IconButton, 
  Divider, Select, MenuItem, FormControl, InputLabel, Tooltip, 
  Fade, Chip, Switch, Table, TableBody, TableCell, TableContainer, 
  TableHead, TableRow, Grid, ToggleButtonGroup, ToggleButton, Dialog, DialogTitle, DialogContent
} from "@mui/material";
import { useTheme, styled, alpha } from "@mui/material/styles";
import { useStudio } from "@/context/StudioContext";
import { useRouter } from "next/navigation";

// Icons
import ArrowBackIcon from "@mui/icons-material/KeyboardArrowLeft";
import ArrowForwardIcon from "@mui/icons-material/KeyboardArrowRight";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import StorageIcon from "@mui/icons-material/Storage";
import SecurityIcon from "@mui/icons-material/Security";
import BoltIcon from "@mui/icons-material/Bolt";
import PublicIcon from "@mui/icons-material/Public";
import CodeIcon from "@mui/icons-material/Code";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import KeyIcon from '@mui/icons-material/Key';
import CloseIcon from '@mui/icons-material/Close';
import QuestionMarkIcon from '@mui/icons-material/QuestionMark';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';

// Internal Components
import RelationshipCanvas, { Relationship } from "../logic/RelationshipCanvas";
import LogicCanvas from "../logic/LogicCanvas";
import CustomScriptPanel from "../custom/CustomScriptPanel";

/* ------------------ Domain Types ------------------ */
type Phase = "data" | "governance" | "behavior" | "exposure";

type DataType = 
  | "uuid" | "string" | "text" | "boolean" | "int" | "float" 
  | "datetime" | "json" 
  | "address" | "uint256" | "bytes32" | "ipfs-hash";

type StorageStrategy = "database" | "on-chain" | "ipfs";

type Field = {
  id: string;
  name: string;
  type: DataType;
  storage: StorageStrategy;
  required: boolean;
  unique: boolean;
  indexed: boolean;
  encrypted: boolean;
  description?: string;
  defaultValue?: string;
};

type Entity = {
  id: string;
  name: string;
  description?: string;
  fields: Field[];
};

function uid() { return Math.random().toString(36).slice(2, 10); }

/* ------------------ Styled Components ------------------ */

// 1. Navigation Dock
const FloatingIsland = styled(Paper)(({ theme }) => ({
  background: theme.palette.mode === 'light' ? 'rgba(255, 255, 255, 0.95)' : 'rgba(20, 20, 23, 0.95)',
  backdropFilter: 'blur(16px)',
  border: `1px solid ${theme.palette.divider}`,
  boxShadow: '0 20px 40px -8px rgba(0, 0, 0, 0.3)',
  borderRadius: 100,
  padding: '8px 24px',
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  zIndex: 1000,
  pointerEvents: 'auto',
}));

// 2. Step Indicator Pill (Top Center)
const StepPill = styled(Paper)(({ theme }) => ({
  background: theme.palette.mode === 'light' ? 'rgba(255, 255, 255, 0.9)' : 'rgba(20, 20, 23, 0.9)',
  backdropFilter: 'blur(10px)',
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: 100,
  padding: '8px 20px',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
  pointerEvents: 'auto',
}));

// 3. The Left Sidebar (Navigation)
const PhaseSidebar = styled(Box)(({ theme }) => ({
  width: 260,
  height: '100%',
  borderRight: `1px solid ${theme.palette.divider}`,
  display: 'flex',
  flexDirection: 'column',
  background: theme.palette.mode === 'light' ? 'rgba(255,255,255,0.5)' : 'rgba(10,10,12,0.5)',
  backdropFilter: 'blur(20px)',
  paddingTop: 80, // clear header
}));

// 4. Sidebar Item
const PhaseItem = styled(Box, { shouldForwardProp: (p) => p !== 'active' })<{ active?: boolean }>(({ theme, active }) => ({
  padding: '16px 24px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  borderLeft: `3px solid ${active ? theme.palette.primary.main : 'transparent'}`,
  background: active ? alpha(theme.palette.primary.main, 0.05) : 'transparent',
  color: active ? theme.palette.primary.main : theme.palette.text.secondary,
  transition: 'all 0.2s ease',
  '&:hover': {
    background: active ? alpha(theme.palette.primary.main, 0.08) : alpha(theme.palette.action.hover, 0.5),
    color: active ? theme.palette.primary.main : theme.palette.text.primary,
  }
}));

// 5. Main Workspace
const Workspace = styled(Box)(({ theme }) => ({
  flex: 1,
  height: '100%',
  position: 'relative',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  paddingTop: 80, // Clear header space
}));

// Opaque Menu
const OPAQUE_MENU_PROPS = {
  PaperProps: {
    sx: {
      backgroundImage: 'none',
      backgroundColor: (t: any) => t.palette.mode === 'light' ? '#ffffff' : '#1e1e20',
      border: '1px solid',
      borderColor: 'divider',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
    }
  }
};

/* ====================================================================== */
export default function Step2({ goPrev, goNext }: { goPrev?: () => void; goNext?: () => void }) {
  const theme = useTheme();
  const { setStudioState } = useStudio();
  const router = useRouter();

  // --- STATE ---
  const [phase, setPhase] = useState<Phase>("data");
  const [entities, setEntities] = useState<Entity[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [logicMode, setLogicMode] = useState<'visual' | 'code'>('visual');
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Derived
  const selectedEntity = useMemo(() => entities.find(e => e.id === selectedEntityId) || null, [entities, selectedEntityId]);

  /* --- SEEDING (Restored) --- */
  useEffect(() => {
    // 1. Check for Draft
    const savedDraft = localStorage.getItem('draft:local:3'); 
    if (savedDraft) {
       try {
         const parsed = JSON.parse(savedDraft);
         if (parsed.data?.entities?.length) {
            setEntities(parsed.data.entities);
            setRelationships(parsed.data.relationships || []);
            setSelectedEntityId(parsed.data.entities[0].id);
            return;
         }
       } catch {}
    }

    // 2. Seed from Modules
    try {
      const step1Raw = localStorage.getItem('cerulea.step1.graph');
      const step1Graph = step1Raw ? JSON.parse(step1Raw) : null;
      let moduleIds: string[] = [];
      
      if (step1Graph?.nodes) {
         moduleIds = step1Graph.nodes.map((n: any) => n.data?.moduleId).filter(Boolean);
      } else {
         const tplMods = localStorage.getItem('cerulea.templateModules');
         if (tplMods) moduleIds = JSON.parse(tplMods);
      }

      const seedEntities: Entity[] = [];
      const addEnt = (name: string, desc: string, fields: Partial<Field>[]) => {
         seedEntities.push({
            id: uid(), name, description: desc,
            fields: fields.map(f => ({
               id: uid(), type: 'string', storage: 'database', required: false, unique: false, indexed: false, encrypted: false,
               ...f, name: f.name || 'new_field'
            } as Field))
         });
      };

      if (moduleIds.some(m => m.includes('auth'))) {
         addEnt('User', 'Core identity', [
            { name: 'id', type: 'uuid', storage: 'database', required: true, unique: true },
            { name: 'wallet', type: 'address', storage: 'database', unique: true, indexed: true },
            { name: 'email', type: 'string', storage: 'database', encrypted: true },
            { name: 'role', type: 'string', storage: 'database', defaultValue: "'USER'" }
         ]);
      }

      if (moduleIds.some(m => m.includes('nft'))) {
         addEnt('Collection', 'NFT Contract', [
            { name: 'address', type: 'address', storage: 'on-chain', required: true, unique: true },
            { name: 'name', type: 'string', storage: 'on-chain', required: true },
            { name: 'uri', type: 'string', storage: 'on-chain' }
         ]);
         addEnt('Asset', 'NFT Item', [
            { name: 'tokenId', type: 'uint256', storage: 'on-chain', required: true, indexed: true },
            { name: 'owner', type: 'address', storage: 'on-chain', indexed: true },
            { name: 'metadata', type: 'ipfs-hash', storage: 'on-chain' }
         ]);
      }

      if (seedEntities.length === 0) {
         addEnt('Item', 'Generic Model', [
            { name: 'id', type: 'uuid', storage: 'database', required: true, unique: true },
            { name: 'name', type: 'string', storage: 'database', required: true },
            { name: 'createdAt', type: 'datetime', storage: 'database', defaultValue: 'now()' }
         ]);
      }

      setEntities(seedEntities);
      if (seedEntities.length > 0) setSelectedEntityId(seedEntities[0].id);

    } catch (e) { console.warn("Seeding error:", e); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* --- ACTIONS --- */
  const handleSave = () => {
     localStorage.setItem('draft:local:3', JSON.stringify({ data: { entities, relationships }, t: Date.now() }));
     if (goNext) goNext(); else router.push('/studio/step4');
  };

  const addEntity = () => {
     const id = uid();
     const newEnt: Entity = {
        id, name: 'NewModel', description: '',
        fields: [{ id: uid(), name: 'id', type: 'uuid', storage: 'database', required: true, unique: true, indexed: true, encrypted: false }]
     };
     setEntities([...entities, newEnt]);
     setSelectedEntityId(id);
  };

  const updateEntity = (id: string, patch: Partial<Entity>) => {
     setEntities(prev => prev.map(e => e.id === id ? { ...e, ...patch } : e));
  };

  const addField = () => {
     if (!selectedEntity) return;
     const newField: Field = {
        id: uid(), name: 'newField', type: 'string', storage: 'database', required: false, unique: false, indexed: false, encrypted: false
     };
     updateEntity(selectedEntity.id, { fields: [...selectedEntity.fields, newField] });
  };

  const updateField = (entId: string, fieldId: string, patch: Partial<Field>) => {
     setEntities(prev => prev.map(e => {
        if (e.id !== entId) return e;
        return { ...e, fields: e.fields.map(f => f.id === fieldId ? { ...f, ...patch } : f) };
     }));
  };

  const deleteField = (entId: string, fieldId: string) => {
     setEntities(prev => prev.map(e => {
        if (e.id !== entId) return e;
        return { ...e, fields: e.fields.filter(f => f.id !== fieldId) };
     }));
  };

  /* --- RENDERERS --- */

  // PHASE 1: DATA
  const renderDataLayer = () => (
    <Box sx={{ height: '100%', display: 'flex' }}>
       {/* List */}
       <Box sx={{ width: 280, borderRight: `1px solid ${theme.palette.divider}`, bgcolor: alpha(theme.palette.background.default, 0.3), overflowY: 'auto' }}>
          <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
             <Typography variant="overline" fontWeight={800} color="text.secondary">ENTITIES</Typography>
             <IconButton size="small" onClick={addEntity} color="primary"><AddIcon fontSize="small" /></IconButton>
          </Box>
          {entities.map(ent => (
             <Box 
                key={ent.id} 
                onClick={() => setSelectedEntityId(ent.id)}
                sx={{ 
                   p: 1.5, mx: 1, mb: 0.5, borderRadius: 2, cursor: 'pointer',
                   bgcolor: selectedEntityId === ent.id ? alpha(theme.palette.primary.main, 0.1) : 'transparent',
                   color: selectedEntityId === ent.id ? 'primary.main' : 'text.primary',
                   '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.05) }
                }}
             >
                <Stack direction="row" alignItems="center" spacing={1.5}>
                   <StorageIcon fontSize="small" color="inherit" sx={{ opacity: 0.7 }} />
                   <Typography variant="body2" fontWeight={700}>{ent.name}</Typography>
                </Stack>
             </Box>
          ))}
       </Box>

       {/* Editor */}
       {selectedEntity ? (
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
             <Box sx={{ p: 3, borderBottom: `1px solid ${theme.palette.divider}`, bgcolor: alpha(theme.palette.background.paper, 0.5) }}>
                <Stack direction="row" alignItems="center" spacing={2}>
                   <TextField 
                      variant="standard" 
                      value={selectedEntity.name} 
                      onChange={e => updateEntity(selectedEntity.id, { name: e.target.value })}
                      InputProps={{ disableUnderline: true, style: { fontSize: '1.5rem', fontWeight: 800 } }}
                   />
                   <Chip label="Database Table" size="small" color="primary" variant="outlined" />
                </Stack>
             </Box>

             <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
                <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
                   <Table size="small">
                      <TableHead sx={{ bgcolor: alpha(theme.palette.action.hover, 0.05) }}>
                         <TableRow>
                            <TableCell width="20%">Field Name</TableCell>
                            <TableCell width="15%">Type</TableCell>
                            <TableCell width="15%">Storage</TableCell>
                            <TableCell width="25%">Constraints</TableCell>
                            <TableCell width="20%">Default</TableCell>
                            <TableCell width="5%"></TableCell>
                         </TableRow>
                      </TableHead>
                      <TableBody>
                         {selectedEntity.fields.map(f => (
                            <TableRow key={f.id} hover>
                               <TableCell>
                                  <TextField 
                                     size="small" fullWidth value={f.name} variant="standard"
                                     onChange={e => updateField(selectedEntity.id, f.id, { name: e.target.value })}
                                     InputProps={{ 
                                        disableUnderline: true,
                                        startAdornment: f.name === 'id' ? <KeyIcon fontSize="small" color="warning" sx={{ mr:1 }} /> : null,
                                        style: { fontWeight: 600 }
                                     }}
                                  />
                               </TableCell>
                               <TableCell>
                                  <Select 
                                     size="small" fullWidth value={f.type} variant="standard" disableUnderline
                                     onChange={e => updateField(selectedEntity.id, f.id, { type: e.target.value as DataType })}
                                     MenuProps={OPAQUE_MENU_PROPS as any}
                                  >
                                     <MenuItem value="uuid">UUID</MenuItem>
                                     <MenuItem value="string">String</MenuItem>
                                     <MenuItem value="int">Integer</MenuItem>
                                     <MenuItem value="boolean">Boolean</MenuItem>
                                     <MenuItem value="datetime">DateTime</MenuItem>
                                     <Divider />
                                     <MenuItem value="address">Address</MenuItem>
                                     <MenuItem value="uint256">Uint256</MenuItem>
                                  </Select>
                               </TableCell>
                               <TableCell>
                                  <Select 
                                     size="small" fullWidth value={f.storage} variant="standard" disableUnderline
                                     onChange={e => updateField(selectedEntity.id, f.id, { storage: e.target.value as StorageStrategy })}
                                     MenuProps={OPAQUE_MENU_PROPS as any}
                                     sx={{ color: f.storage === 'on-chain' ? 'warning.main' : 'text.primary' }}
                                  >
                                     <MenuItem value="database">Database</MenuItem>
                                     <MenuItem value="on-chain">On-Chain</MenuItem>
                                     <MenuItem value="ipfs">IPFS</MenuItem>
                                  </Select>
                               </TableCell>
                               <TableCell>
                                  <Stack direction="row" spacing={1}>
                                     <Chip label="Req" size="small" clickable onClick={() => updateField(selectedEntity.id, f.id, { required: !f.required })} color={f.required ? "primary" : "default"} variant={f.required ? "filled" : "outlined"} />
                                     <Chip label="Unq" size="small" clickable onClick={() => updateField(selectedEntity.id, f.id, { unique: !f.unique })} color={f.unique ? "secondary" : "default"} variant={f.unique ? "filled" : "outlined"} />
                                     <Chip label="Priv" size="small" clickable onClick={() => updateField(selectedEntity.id, f.id, { encrypted: !f.encrypted })} color={f.encrypted ? "success" : "default"} variant={f.encrypted ? "filled" : "outlined"} />
                                  </Stack>
                               </TableCell>
                               <TableCell>
                                  <TextField 
                                     size="small" fullWidth placeholder="-" 
                                     value={f.defaultValue || ''} 
                                     onChange={e => updateField(selectedEntity.id, f.id, { defaultValue: e.target.value })}
                                  />
                               </TableCell>
                               <TableCell>
                                  <IconButton size="small" color="error" onClick={() => deleteField(selectedEntity.id, f.id)}><DeleteOutlineIcon fontSize="small" /></IconButton>
                               </TableCell>
                            </TableRow>
                         ))}
                      </TableBody>
                   </Table>
                </TableContainer>
                <Button startIcon={<AddIcon />} sx={{ mt: 2 }} onClick={addField}>Add Field</Button>
             </Box>
          </Box>
       ) : (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.5 }}>Select a model</Box>
       )}
    </Box>
  );

  // PHASE 2: GOVERNANCE
  const renderGovernance = () => (
    <Box sx={{ p: 4, height: '100%', overflowY: 'auto', display: 'flex', justifyContent: 'center' }}>
       <Box sx={{ width: '100%', maxWidth: 1000 }}>
          <Typography variant="h5" fontWeight={800} gutterBottom>Access & Rules</Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3, mb: 4 }}>
             <Table>
                <TableHead sx={{ bgcolor: alpha(theme.palette.action.hover, 0.05) }}>
                   <TableRow>
                      <TableCell width="25%">ENTITY</TableCell>
                      <TableCell width="20%">CREATE</TableCell>
                      <TableCell width="20%">READ</TableCell>
                      <TableCell width="20%">UPDATE</TableCell>
                      <TableCell width="15%">DELETE</TableCell>
                   </TableRow>
                </TableHead>
                <TableBody>
                   {entities.map(ent => (
                      <TableRow key={ent.id}>
                         <TableCell sx={{ fontWeight: 700 }}>{ent.name}</TableCell>
                         {['Create', 'Read', 'Update', 'Delete'].map((action, i) => (
                            <TableCell key={action}>
                               <Select size="small" fullWidth defaultValue={i === 1 ? 'public' : 'owner'} MenuProps={OPAQUE_MENU_PROPS as any} sx={{ borderRadius: 2 }}>
                                  <MenuItem value="public">Public</MenuItem>
                                  <MenuItem value="auth">Auth User</MenuItem>
                                  <MenuItem value="owner">Owner</MenuItem>
                                  <MenuItem value="admin">Admin</MenuItem>
                               </Select>
                            </TableCell>
                         ))}
                      </TableRow>
                   ))}
                </TableBody>
             </Table>
          </TableContainer>
       </Box>
    </Box>
  );

  // PHASE 3: BEHAVIOR (Full Screen)
  const renderBehavior = () => (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
       <Box sx={{ p: 2, px: 4, borderBottom: `1px solid ${theme.palette.divider}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>Logic & Triggers</Typography>
          <ToggleButtonGroup size="small" value={logicMode} exclusive onChange={(_, v) => v && setLogicMode(v)}>
             <ToggleButton value="visual"><AccountTreeIcon sx={{ mr: 1 }} /> Visual</ToggleButton>
             <ToggleButton value="code"><CodeIcon sx={{ mr: 1 }} /> Code</ToggleButton>
          </ToggleButtonGroup>
       </Box>
       <Box sx={{ flex: 1, position: 'relative', bgcolor: logicMode === 'code' ? '#1e1e1e' : 'transparent' }}>
          {logicMode === 'visual' ? <LogicCanvas /> : <CustomScriptPanel />}
       </Box>
    </Box>
  );

  // PHASE 4: EXPOSURE
  const renderExposure = () => (
    <Box sx={{ p: 4, height: '100%', overflowY: 'auto', display: 'flex', justifyContent: 'center' }}>
       <Box sx={{ width: '100%', maxWidth: 1000 }}>
          <Typography variant="h5" fontWeight={800} gutterBottom>API & Visibility</Typography>
          
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
             <Table>
                <TableHead sx={{ bgcolor: alpha(theme.palette.action.hover, 0.05) }}>
                   <TableRow>
                      <TableCell width="30%">ENTITY</TableCell>
                      <TableCell width="20%" align="center">ON-CHAIN</TableCell>
                      <TableCell width="20%" align="center">API PUBLIC</TableCell>
                      <TableCell width="30%" align="center">ENCRYPTION</TableCell>
                   </TableRow>
                </TableHead>
                <TableBody>
                   {entities.map(ent => (
                      <TableRow key={ent.id}>
                         <TableCell sx={{ fontWeight: 700 }}>{ent.name}</TableCell>
                         <TableCell align="center"><Switch size="small" /></TableCell>
                         <TableCell align="center"><Switch size="small" defaultChecked /></TableCell>
                         <TableCell align="center">
                            <Chip label="At Rest" size="small" variant="outlined" />
                         </TableCell>
                      </TableRow>
                   ))}
                </TableBody>
             </Table>
          </TableContainer>
       </Box>
    </Box>
  );

  return (
    // MAIN CONTAINER (Fixed 100vh)
    <Box sx={{ width: '100%', height: 'calc(100vh - 60px)', position: 'fixed', inset: 0, top: 60, bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }}>
       
       {/* Background */}
       <Box sx={{ position: 'absolute', inset: 0, opacity: 0.3, zIndex: -1, 
          backgroundImage: theme.palette.mode === 'light' ? 'radial-gradient(#ccc 1px, transparent 1px)' : 'radial-gradient(#333 1px, transparent 1px)', 
          backgroundSize: '24px 24px' 
       }} />

       {/* STEP INDICATOR (Floating Top Center) */}
       <Box sx={{ position: 'absolute', top: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 10, pointerEvents: 'none' }}>
          <StepPill>
             <Typography variant="overline" fontWeight={800} color="primary" sx={{ letterSpacing: 1, lineHeight: 1 }}>STEP 3 OF 6</Typography>
             <Divider orientation="vertical" flexItem sx={{ height: 14, my: 'auto', opacity: 0.5 }} />
             <Typography variant="subtitle2" fontWeight={700}>Data & Logic</Typography>
          </StepPill>
       </Box>

       {/* FLEX LAYOUT: Sidebar | Content */}
       <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          
          {/* LEFT SIDEBAR (Navigation) */}
          <PhaseSidebar>
             <Stack spacing={1} sx={{ p: 2 }}>
                <PhaseItem active={phase === 'data'} onClick={() => setPhase('data')}>
                   <StorageIcon fontSize="small" /> <Typography variant="subtitle2" fontWeight={700}>Data Layer</Typography>
                </PhaseItem>
                <PhaseItem active={phase === 'governance'} onClick={() => setPhase('governance')}>
                   <SecurityIcon fontSize="small" /> <Typography variant="subtitle2" fontWeight={700}>Governance</Typography>
                </PhaseItem>
                <PhaseItem active={phase === 'behavior'} onClick={() => setPhase('behavior')}>
                   <BoltIcon fontSize="small" /> <Typography variant="subtitle2" fontWeight={700}>Behavior</Typography>
                </PhaseItem>
                <PhaseItem active={phase === 'exposure'} onClick={() => setPhase('exposure')}>
                   <PublicIcon fontSize="small" /> <Typography variant="subtitle2" fontWeight={700}>Exposure</Typography>
                </PhaseItem>
             </Stack>
          </PhaseSidebar>

          {/* MAIN CONTENT */}
          <Workspace>
             <Fade in={phase === 'data'} mountOnEnter unmountOnExit><Box height="100%">{renderDataLayer()}</Box></Fade>
             <Fade in={phase === 'governance'} mountOnEnter unmountOnExit><Box height="100%">{renderGovernance()}</Box></Fade>
             <Fade in={phase === 'behavior'} mountOnEnter unmountOnExit><Box height="100%">{renderBehavior()}</Box></Fade>
             <Fade in={phase === 'exposure'} mountOnEnter unmountOnExit><Box height="100%">{renderExposure()}</Box></Fade>
          </Workspace>

       </Box>

       {/* FLOATING DOCK (Bottom) */}
       <Box sx={{ position: 'absolute', bottom: 32, left: '50%', transform: 'translateX(-50%)', zIndex: 100 }}>
          <FloatingIsland elevation={6}>
             <Tooltip title="Back">
               <IconButton onClick={goPrev ? goPrev : () => router.back()} size="small" sx={{border: '1px solid', borderColor:'divider'}}>
                  <ArrowBackIcon />
               </IconButton>
             </Tooltip>
             <Divider orientation="vertical" flexItem sx={{ height: 20, my: 'auto' }} />
             
             <Tooltip title="Help & Guide">
                <IconButton size="small" color="primary" onClick={() => setIsHelpOpen(true)}><QuestionMarkIcon fontSize="small" /></IconButton>
             </Tooltip>

             <Divider orientation="vertical" flexItem sx={{ height: 20, my: 'auto' }} />
             
             <Button variant="contained" onClick={handleSave} endIcon={<ArrowForwardIcon />} sx={{ borderRadius: 100, px: 3, fontWeight: 700 }}>
                Save & Next
             </Button>
          </FloatingIsland>
       </Box>

       {/* HELP DIALOG */}
       <Dialog open={isHelpOpen} onClose={() => setIsHelpOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 4 } }}>
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 3 }}>
             <Typography variant="h6" fontWeight={800}>
                {phase === 'data' && 'Data Layer Guide'}
                {phase === 'governance' && 'Governance Guide'}
                {phase === 'behavior' && 'Behavior Guide'}
                {phase === 'exposure' && 'Exposure Guide'}
             </Typography>
             <IconButton onClick={() => setIsHelpOpen(false)}><CloseIcon /></IconButton>
          </DialogTitle>
          <DialogContent dividers sx={{ p: 4 }}>
             <Typography variant="body1" color="text.secondary" paragraph>
                {phase === 'data' && "Define your application's entities (e.g. User, Project, NFT). These will be compiled into database tables or smart contract structs depending on your storage choice."}
                {phase === 'governance' && "Set the rules for who can interact with your data. Access Control Rules (ACR) determine who can Create, Read, Update, or Delete records."}
                {phase === 'behavior' && "Design the logic of your application. Triggers allow you to automate workflows, like sending an email when a user signs up or minting an NFT when a payment is received."}
                {phase === 'exposure' && "Control the interface of your application. Toggle which APIs are generated (GraphQL/REST) and ensure sensitive data is encrypted."}
             </Typography>
             <Box bgcolor={alpha(theme.palette.info.main, 0.1)} p={2} borderRadius={2}>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>Pro Tip</Typography>
                <Typography variant="body2" fontSize={13}>
                   {phase === 'data' && "Use 'On-Chain' storage sparingly as it incurs gas costs."}
                   {phase === 'governance' && "Start with 'Owner Only' for critical data to prevent unauthorized access."}
                   {phase === 'behavior' && "Visual flows are great for high-level logic. Switch to 'Script' for complex calculations."}
                   {phase === 'exposure' && "Always encrypt PII (Personally Identifiable Information) before storing it."}
                </Typography>
             </Box>
          </DialogContent>
       </Dialog>

    </Box>
  );
}