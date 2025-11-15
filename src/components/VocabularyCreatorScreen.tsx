import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Plus, Trash2, Sparkles, FolderPlus, ListPlus } from 'lucide-react';
import { projectId, publicAnonKey } from '../utils/supabase/info';

interface VocabularyCreatorScreenProps {
  onBack: () => void;
  onSaveComplete?: (vocabId: string, vocabTitle: string) => void;
  getAuthToken?: () => string;
}

interface WordRow {
  id: string;
  word: string;
  meaning: string;
  derivatives: string;
  synonyms: string;
  antonyms: string;
  example_sentence: string;
  translation: string;
  etymology: string;
}

const getDefaultVocabularyName = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export function VocabularyCreatorScreen({ onBack, onSaveComplete, getAuthToken }: VocabularyCreatorScreenProps) {
  const [vocabularyName, setVocabularyName] = useState(getDefaultVocabularyName());
  const [rows, setRows] = useState<WordRow[]>([
    {
      id: '1',
      word: '',
      meaning: '',
      derivatives: '',
      synonyms: '',
      antonyms: '',
      example_sentence: '',
      translation: '',
      etymology: ''
    }
  ]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showVocabSelector, setShowVocabSelector] = useState(false);
  const [showUnitNameModal, setShowUnitNameModal] = useState(false);
  const [tempUnitName, setTempUnitName] = useState('');
  const [existingVocabs, setExistingVocabs] = useState<any[]>([]);
  const [loadingVocabs, setLoadingVocabs] = useState(false);
  const [selectedVocabId, setSelectedVocabId] = useState<string | null>(null);

  // Load existing vocabularies
  useEffect(() => {
    const loadVocabularies = async () => {
      setLoadingVocabs(true);
      try {
        const response = await fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-e2f98fad/my-own-units`,
          {
            headers: {
              'Authorization': `Bearer ${getAuthToken ? getAuthToken() : publicAnonKey}`
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          setExistingVocabs(data.units || []);
        }
      } catch (error) {
        console.error('Failed to load My Own units:', error);
      } finally {
        setLoadingVocabs(false);
      }
    };

    loadVocabularies();
  }, []);

  const addNewRow = () => {
    const newRow: WordRow = {
      id: Date.now().toString(),
      word: '',
      meaning: '',
      derivatives: '',
      synonyms: '',
      antonyms: '',
      example_sentence: '',
      translation: '',
      etymology: ''
    };
    setRows([...rows, newRow]);
  };

  const deleteRow = (id: string) => {
    if (rows.length === 1) return;
    setRows(rows.filter(row => row.id !== id));
  };

  const updateCell = (rowId: string, columnKey: keyof WordRow, value: string) => {
    setRows(rows.map(row => 
      row.id === rowId ? { ...row, [columnKey]: value } : row
    ));
  };

  const handlePaste = (e: React.ClipboardEvent, rowId: string, columnKey: keyof WordRow) => {
    const pastedText = e.clipboardData.getData('text');
    
    // Check if pasted text contains tabs or newlines (table data)
    if (pastedText.includes('\t') || pastedText.includes('\n')) {
      e.preventDefault();
      
      // Split by newlines to get rows
      const pastedRows = pastedText.split('\n').filter(line => line.trim());
      
      // Get current row index
      const currentRowIndex = rows.findIndex(r => r.id === rowId);
      if (currentRowIndex === -1) return;
      
      const newRows = [...rows];
      
      pastedRows.forEach((pastedRow, index) => {
        const cells = pastedRow.split('\t');
        const targetRowIndex = currentRowIndex + index;
        
        // Create new row if needed
        if (targetRowIndex >= newRows.length) {
          newRows.push({
            id: Date.now().toString() + index,
            word: '',
            meaning: '',
            derivatives: '',
            synonyms: '',
            antonyms: '',
            example_sentence: '',
            translation: '',
            etymology: ''
          });
        }
        
        // Fill in the data
        if (cells[0]) newRows[targetRowIndex].word = cells[0].trim();
        if (cells[1]) newRows[targetRowIndex].meaning = cells[1].trim();
      });
      
      setRows(newRows);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, rowId: string, columnKey: keyof WordRow) => {
    const currentRowIndex = rows.findIndex(r => r.id === rowId);
    
    if (e.key === 'Tab') {
      e.preventDefault();
      
      // Move to next column
      if (columnKey === 'word') {
        // Focus on meaning input
        const meaningInput = document.querySelector(`input[data-row="${rowId}"][data-col="meaning"]`) as HTMLInputElement;
        meaningInput?.focus();
      } else if (columnKey === 'meaning') {
        // Move to next row's word input
        if (currentRowIndex < rows.length - 1) {
          const nextRow = rows[currentRowIndex + 1];
          const nextInput = document.querySelector(`input[data-row="${nextRow.id}"][data-col="word"]`) as HTMLInputElement;
          nextInput?.focus();
        } else {
          // Add new row if at the end
          addNewRow();
          setTimeout(() => {
            const newRowId = rows[rows.length - 1]?.id || '';
            const newInput = document.querySelector(`input[data-row="${newRowId}"][data-col="word"]`) as HTMLInputElement;
            newInput?.focus();
          }, 100);
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      
      // Move to next row's word input
      if (currentRowIndex < rows.length - 1) {
        const nextRow = rows[currentRowIndex + 1];
        const nextInput = document.querySelector(`input[data-row="${nextRow.id}"][data-col="word"]`) as HTMLInputElement;
        nextInput?.focus();
      } else {
        // Add new row if at the end
        addNewRow();
        setTimeout(() => {
          const newRowInputs = document.querySelectorAll(`input[data-col="word"]`);
          const lastInput = newRowInputs[newRowInputs.length - 1] as HTMLInputElement;
          lastInput?.focus();
        }, 100);
      }
    }
  };

  const generateWithAI = async (rowId: string) => {
    const row = rows.find(r => r.id === rowId);
    if (!row || !row.word.trim()) {
      return;
    }

    try {
      // Use batch endpoint with single word
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e2f98fad/generate-vocabulary-batch`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${getAuthToken ? getAuthToken() : publicAnonKey}`
          },
          body: JSON.stringify({
            words: [{ word: row.word }]
          })
        }
      );

      if (!response.ok) {
        throw new Error('AI 생성 실패');
      }

      const data = await response.json();
      const result = data.results?.[0];

      if (!result) {
        throw new Error('AI 응답 형식 오류');
      }

      setRows(rows.map(r => {
        if (r.id === rowId) {
          return {
            ...r,
            meaning: r.meaning || result.meaning || '',
            derivatives: r.derivatives || (Array.isArray(result.derivatives) 
              ? result.derivatives.map((d: any) => `${d.word}: ${d.meaning}`).join(', ')
              : result.derivatives) || '',
            synonyms: r.synonyms || (Array.isArray(result.synonyms) 
              ? result.synonyms.join(', ') 
              : result.synonyms) || '',
            antonyms: r.antonyms || (Array.isArray(result.antonyms) 
              ? result.antonyms.join(', ') 
              : result.antonyms) || '',
            example_sentence: r.example_sentence || result.example || '',
            translation: r.translation || result.translation || '',
            etymology: r.etymology || result.etymology || ''
          };
        }
        return r;
      }));
    } catch (error) {
      console.error('AI 생성 오류:', error);
    }
  };

  const completeVocabulary = async () => {
    const validRows = rows.filter(row => row.word && row.word.trim());
    if (validRows.length === 0) {
      alert('최소 하나의 단어를 입력해주세요!');
      return;
    }

    // Open unit name modal
    setTempUnitName(vocabularyName);
    setShowUnitNameModal(true);
  };

  const createNewUnit = async () => {
    if (!tempUnitName.trim()) {
      alert('유닛 이름을 입력해주세요!');
      return;
    }

    const validRows = rows.filter(row => row.word && row.word.trim());
    
    setIsProcessing(true);
    setShowUnitNameModal(false);

    try {
      // Step 1: Find words that need AI generation
      const wordsNeedingAI = validRows.filter(row => {
        return !row.meaning || !row.derivatives || !row.synonyms || 
               !row.antonyms || !row.example_sentence || !row.translation || !row.etymology;
      });

      console.log(`${wordsNeedingAI.length} words need AI generation out of ${validRows.length} total`);

      const updatedRows = [...rows];

      if (wordsNeedingAI.length > 0) {
        // Step 2: Split into batches of 30 and process 3 batches in parallel
        const BATCH_SIZE = 30;
        const PARALLEL_LIMIT = 3;
        const batches: typeof wordsNeedingAI[] = [];
        
        for (let i = 0; i < wordsNeedingAI.length; i += BATCH_SIZE) {
          batches.push(wordsNeedingAI.slice(i, i + BATCH_SIZE));
        }

        console.log(`Processing ${batches.length} batches of 30 words, 3 batches in parallel`);

        // Process batches in groups of 3 in parallel
        const allResults: any[] = [];
        for (let i = 0; i < batches.length; i += PARALLEL_LIMIT) {
          const batchGroup = batches.slice(i, i + PARALLEL_LIMIT);
          
          const batchPromises = batchGroup.map(async (batch) => {
            try {
              const token = getAuthToken ? getAuthToken() : null;
              
              if (!token) {
                console.error('❌ No auth token for AI generation');
                return [];
              }
              
              const response = await fetch(
                `https://${projectId}.supabase.co/functions/v1/make-server-e2f98fad/generate-vocabulary-batch`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                  },
                  body: JSON.stringify({
                    words: batch.map(row => ({ word: row.word }))
                  })
                }
              );

              if (response.ok) {
                const data = await response.json();
                return data.results || [];
              } else {
                const errorText = await response.text();
                console.error('Batch AI generation failed:', errorText);
                
                // ✅ JSON 파싱 시도
                try {
                  const errorData = JSON.parse(errorText);
                  if (errorData.code === 401) {
                    alert('인증이 만료되었습니다. 다시 로그인해주세요.');
                  }
                } catch (e) {
                  // JSON이 아닌 경우 무시
                }
                
                return [];
              }
            } catch (error) {
              console.error('Batch AI generation error:', error);
              return [];
            }
          });

          const batchResults = await Promise.all(batchPromises);
          allResults.push(...batchResults.flat());
        }

        console.log(`Generated data for ${allResults.length} words`);

        // Step 3: Merge AI results back into updatedRows
        allResults.forEach(aiData => {
          const rowIndex = updatedRows.findIndex(r => r.word.toLowerCase() === aiData.word.toLowerCase());
          if (rowIndex !== -1) {
            updatedRows[rowIndex] = {
              ...updatedRows[rowIndex],
              meaning: updatedRows[rowIndex].meaning || aiData.meaning || '',
              derivatives: updatedRows[rowIndex].derivatives || (
                Array.isArray(aiData.derivatives) 
                  ? aiData.derivatives.map((d: any) => `${d.word}: ${d.meaning}`).join(', ')
                  : aiData.derivatives || ''
              ),
              synonyms: updatedRows[rowIndex].synonyms || (
                Array.isArray(aiData.synonyms) 
                  ? aiData.synonyms.join(', ')
                  : aiData.synonyms || ''
              ),
              antonyms: updatedRows[rowIndex].antonyms || (
                Array.isArray(aiData.antonyms) 
                  ? aiData.antonyms.join(', ')
                  : aiData.antonyms || ''
              ),
              example_sentence: updatedRows[rowIndex].example_sentence || aiData.example || '',
              translation: updatedRows[rowIndex].translation || aiData.translation || '',
              etymology: updatedRows[rowIndex].etymology || aiData.etymology || ''
            };
          }
        });
      }

      // Step 4: Save vocabulary with updated data
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e2f98fad/save-vocabulary`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${getAuthToken ? getAuthToken() : publicAnonKey}`
          },
          body: JSON.stringify({
            title: tempUnitName,
            category: 'My Own',
            level: 'Beginner',
            words: updatedRows.filter(row => row.word && row.word.trim()).map(row => ({
              word: row.word,
              meaning: row.meaning || '',
              derivatives: row.derivatives || '',
              synonyms: row.synonyms || '',
              antonyms: row.antonyms || '',
              example: row.example_sentence || '',
              translation: row.translation || '',
              etymology: row.etymology || ''
            }))
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || '저장 실패');
      }

      const data = await response.json();
      alert(`유닛 "${tempUnitName}"이(가) My Own에 추가되었습니다! 🎉`);
      
      // Call onSaveComplete if provided (BEFORE resetting the form and navigating back)
      if (onSaveComplete && data.vocabulary) {
        onSaveComplete(data.vocabulary.id, tempUnitName);
      }
      
      // Reset form
      setVocabularyName(getDefaultVocabularyName());
      setTempUnitName('');
      setRows([{
        id: '1',
        word: '',
        meaning: '',
        derivatives: '',
        synonyms: '',
        antonyms: '',
        example_sentence: '',
        translation: '',
        etymology: ''
      }]);
      
      // Don't auto-navigate back anymore - onSaveComplete will handle navigation
    } catch (error) {
      console.error('처리 오류:', error);
      alert(`유닛 생성 중 오류가 발생했습니다:\n${error}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const addToExistingVocabulary = async (vocabularyId: string) => {
    const validRows = rows.filter(row => row.word && row.word.trim());
    if (validRows.length === 0) {
      alert('최소 하나의 단어를 입력해주세요!');
      return;
    }

    setIsProcessing(true);
    setShowVocabSelector(false);

    try {
      // Step 1: Generate AI content for all words with empty fields
      for (const row of validRows) {
        const hasEmptyFields = !row.meaning || !row.derivatives || !row.synonyms || 
                              !row.antonyms || !row.example_sentence || !row.translation || !row.etymology;
        
        if (hasEmptyFields) {
          await generateWithAI(row.id);
        }
      }

      // Wait a bit for state to update
      await new Promise(resolve => setTimeout(resolve, 500));

      // Step 2: Add to existing vocabulary
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e2f98fad/add-words-to-vocabulary`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${getAuthToken ? getAuthToken() : publicAnonKey}`
          },
          body: JSON.stringify({
            vocabularyId: vocabularyId,
            rows: rows
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || '추가 실패');
      }

      const selectedVocab = existingVocabs.find(v => v.id === vocabularyId);
      alert(`"${selectedVocab?.title}"에 ${validRows.length}개 단어가 추가되었습니다! 🎉`);
      
      // Reset form
      setVocabularyName(getDefaultVocabularyName());
      setRows([{
        id: '1',
        word: '',
        meaning: '',
        derivatives: '',
        synonyms: '',
        antonyms: '',
        example_sentence: '',
        translation: '',
        etymology: ''
      }]);
    } catch (error) {
      console.error('추가 오류:', error);
      alert(`단어 추가 중 오류가 발생했습니다:\n${error}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-gradient-to-b from-[#D4C5FF] to-[#E5D9FF]">
      {/* Header */}
      <div className="relative overflow-hidden" style={{ background: 'transparent' }}>
        <div className="flex items-center justify-between p-6 backdrop-blur-xl border-b border-white/20">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={onBack}
            className="w-11 h-11 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg border border-white/40"
          >
            <ArrowLeft className="w-5 h-5 text-[#491B6D]" />
          </motion.button>
          
          <div className="flex items-center gap-3">
            <div className="text-center">
              <h1 className="text-lg" style={{ fontWeight: 700, color: '#491B6D' }}>
                Make Your Own!
              </h1>
              <p className="text-xs" style={{ color: '#6B7280' }}>단어만 입력해도 나머지 모두 채워드려요</p>
            </div>
          </div>
          
          <div className="w-11 h-11" />
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto px-4 py-4">
        <div className="bg-white/95 backdrop-blur-lg rounded-md border border-white/40 shadow-md overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-[#491B6D] text-white">
                <th className="w-10 py-2 text-xs text-center border-r border-white/20">#</th>
                <th className="py-2 px-3 text-xs text-left border-r border-white/20">단어</th>
                <th className="py-2 px-3 text-xs text-left border-r border-white/20">뜻</th>
                <th className="w-14 py-2 text-xs text-center">삭제</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} className="border-b border-gray-100 last:border-b-0">
                  <td className="py-2 text-center text-xs text-gray-500 border-r border-gray-100">
                    {index + 1}
                  </td>
                  <td className="py-2 px-2 border-r border-gray-100">
                    <input
                      type="text"
                      value={row.word}
                      onChange={(e) => updateCell(row.id, 'word', e.target.value)}
                      placeholder="단어"
                      className="w-full px-2 py-1.5 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#491B6D] focus:border-transparent"
                      style={{ color: '#491B6D' }}
                      onPaste={(e) => handlePaste(e, row.id, 'word')}
                      onKeyDown={(e) => handleKeyDown(e, row.id, 'word')}
                      data-row={row.id}
                      data-col="word"
                    />
                  </td>
                  <td className="py-2 px-2 border-r border-gray-100">
                    <input
                      type="text"
                      value={row.meaning}
                      onChange={(e) => updateCell(row.id, 'meaning', e.target.value)}
                      placeholder="뜻"
                      className="w-full px-2 py-1.5 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#491B6D] focus:border-transparent"
                      style={{ color: '#333' }}
                      onPaste={(e) => handlePaste(e, row.id, 'meaning')}
                      onKeyDown={(e) => handleKeyDown(e, row.id, 'meaning')}
                      data-row={row.id}
                      data-col="meaning"
                    />
                  </td>
                  <td className="py-2 text-center">
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => deleteRow(row.id)}
                      disabled={rows.length === 1}
                      className="p-1.5 text-red-500 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </motion.button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Row Button */}
        <div className="mt-3 flex items-center justify-end gap-2">
          <div className="text-xs" style={{ color: '#6B7280' }}>
            엔터로 다음 행 이동 • 단어 목록 복붙 가능
          </div>
          
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={addNewRow}
            className="px-4 py-2.5 rounded-lg bg-white/90 backdrop-blur-lg border border-dashed border-[#491B6D] text-[#491B6D] flex items-center justify-center gap-2 shadow-sm text-xs"
            style={{ fontWeight: 600 }}
          >
            <Plus className="w-4 h-4" />
            행 추가
          </motion.button>
        </div>
      </div>

      {/* Bottom Buttons */}
      <div className="p-4 bg-gradient-to-t from-[#E5D9FF] via-[#E5D9FF] to-transparent backdrop-blur-lg border-t border-white/20">
        <div className="flex gap-2">
          {/* Create New Vocabulary Button */}
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={completeVocabulary}
            disabled={isProcessing || rows.every(r => !r.word.trim())}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#491B6D] to-[#5E2278] text-white flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 text-sm"
            style={{ fontWeight: 600 }}
          >
            {isProcessing ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                처리 중...
              </>
            ) : (
              <>
                <FolderPlus className="w-4 h-4" />
                새로운 유닛으로
              </>
            )}
          </motion.button>

          {/* Add to Existing Button */}
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowVocabSelector(true)}
            disabled={isProcessing || rows.every(r => !r.word.trim()) || existingVocabs.length === 0}
            className="flex-1 py-3 rounded-xl bg-white/90 backdrop-blur-lg text-[#491B6D] flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 border border-[#491B6D]/30 text-sm"
            style={{ fontWeight: 600 }}
          >
            <ListPlus className="w-4 h-4" />
            기존 유닛에 추가
          </motion.button>
        </div>
      </div>

      {/* Vocabulary Selector Modal */}
      {showVocabSelector && (
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[70vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-gray-200">
              <h3 className="text-center" style={{ fontWeight: 700, color: '#491B6D' }}>
                어느 단어장에 추가할까요?
              </h3>
            </div>

            {/* Vocabulary List */}
            <div className="flex-1 overflow-auto p-4">
              {loadingVocabs ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-6 h-6 border-2 border-[#491B6D] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : existingVocabs.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-sm">
                  아직 생성된 단어장이 없습니다
                </div>
              ) : (
                <div className="space-y-2">
                  {existingVocabs.map((vocab) => (
                    <motion.button
                      key={vocab.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedVocabId(vocab.id)}
                      className={`w-full p-3 rounded-lg border text-left transition-all ${
                        selectedVocabId === vocab.id
                          ? 'bg-gradient-to-r from-[#491B6D] to-[#5E2278] border-[#491B6D]'
                          : 'bg-gradient-to-r from-[#F0EBFF] to-[#F8F5FF] border-[#491B6D]/20'
                      }`}
                    >
                      <div className={`text-sm ${selectedVocabId === vocab.id ? 'text-white' : 'text-[#491B6D]'}`} style={{ fontWeight: 600 }}>
                        {vocab.title}
                      </div>
                      <div className={`text-xs mt-1 ${selectedVocabId === vocab.id ? 'text-white/80' : 'text-gray-500'}`}>
                        {vocab.wordsPerUnit || 0}개 단어
                      </div>
                    </motion.button>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-gray-200">
              <div className="flex gap-2">
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setShowVocabSelector(false);
                    setSelectedVocabId(null);
                  }}
                  className="flex-1 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm flex items-center justify-center"
                  style={{ fontWeight: 600 }}
                >
                  취소
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (selectedVocabId) {
                      addToExistingVocabulary(selectedVocabId);
                      setSelectedVocabId(null);
                    }
                  }}
                  disabled={!selectedVocabId}
                  className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-[#491B6D] to-[#5E2278] text-white text-sm flex items-center justify-center disabled:opacity-50"
                  style={{ fontWeight: 600 }}
                >
                  추가
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Unit Name Modal */}
      {showUnitNameModal && (
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[70vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-gray-200">
              <h3 className="text-center" style={{ fontWeight: 700, color: '#491B6D' }}>
                유닛 이름을 입력해주세요
              </h3>
            </div>

            {/* Unit Name Input */}
            <div className="p-4">
              <input
                type="text"
                value={tempUnitName}
                onChange={(e) => setTempUnitName(e.target.value)}
                placeholder="유닛 이름"
                className="w-full px-2 py-1.5 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-[#491B6D] focus:border-transparent"
                style={{ color: '#491B6D' }}
              />
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-gray-200">
              <div className="flex gap-2">
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowUnitNameModal(false)}
                  className="flex-1 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm flex items-center justify-center"
                  style={{ fontWeight: 600 }}
                >
                  취소
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={createNewUnit}
                  className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-[#491B6D] to-[#5E2278] text-white text-sm flex items-center justify-center"
                  style={{ fontWeight: 600 }}
                >
                  생성
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}