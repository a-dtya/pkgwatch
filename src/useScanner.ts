import { useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

// Define the shape of the data coming from Bumblebee
export interface ScannerRecord {
  record_type: 'package' | 'finding' | 'scan_summary' | 'diagnostic';
  ecosystem?: string;
  package_name?: string;
  version?: string;
  project_path?: string;
  confidence?: string;
  message?: string; // For diagnostics
}

export function useScanner() {
  const [records, setRecords] = useState<ScannerRecord[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startScan = useCallback(async () => {
    setIsScanning(true);
    setError(null);
    setRecords([]); 

    let unlistenLine: UnlistenFn | null = null;
    let unlistenFinish: UnlistenFn | null = null;

    try {
      // 1. Download the latest Threat Feed from your GitHub CDN
      // Replace the old github.io link with the raw.githubusercontent link
      const response = await fetch('https://raw.githubusercontent.com/a-dtya/pkgwatch-threat-feed/main/catalog.json');
      if (!response.ok) throw new Error("Failed to download threat feed.");
      const catalogData = await response.text();

      // 2. Send it to Rust to save securely to the OS, returning the file path
      const catalogPath = await invoke<string>('save_catalog', { catalogData });

      // 3. Set up the listeners (Same as before)
      unlistenLine = await listen<string>('scan_result_line', (event) => {
        try {
          if (!event.payload.trim()) return;
          const parsedRecord = JSON.parse(event.payload) as ScannerRecord;
          setRecords((prev) => [...prev, parsedRecord]);
        } catch (e) {
          console.error("Failed to parse scanner output:", event.payload);
        }
      });

      unlistenFinish = await listen<number>('scan_finished', () => {
        setIsScanning(false);
        if (unlistenLine) unlistenLine();
        if (unlistenFinish) unlistenFinish();
      });

      // 4. Tell Rust to spawn the Go sidecar, passing the new path!
      await invoke('start_baseline_scan', { catalogPath });
      
    } catch (e: any) {
      setError(e.toString());
      setIsScanning(false);
      if (unlistenLine) unlistenLine();
      if (unlistenFinish) unlistenFinish();
    }
  }, []);

  return {
    records,
    isScanning,
    error,
    startScan
  };
}