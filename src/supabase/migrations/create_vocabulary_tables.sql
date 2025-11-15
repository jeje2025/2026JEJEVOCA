-- =====================================================
-- JEJEVOCA Vocabulary Database Schema
-- =====================================================
-- This migration creates all necessary tables for the vocabulary learning app.
-- Run this SQL in your Supabase SQL Editor.
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- 1. SHARED VOCABULARIES TABLE
-- =====================================================
-- Stores vocabulary sets that can be shared/downloaded by users
CREATE TABLE IF NOT EXISTS shared_vocabularies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  total_words INTEGER NOT NULL DEFAULT 0,
  category TEXT, -- e.g., "TOEIC", "SAT", "General English"
  difficulty_level TEXT, -- e.g., "beginner", "intermediate", "advanced"
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- 2. SHARED WORDS TABLE
-- =====================================================
-- Stores individual words for each shared vocabulary
CREATE TABLE IF NOT EXISTS shared_words (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vocabulary_id UUID NOT NULL REFERENCES shared_vocabularies(id) ON DELETE CASCADE,
  word TEXT NOT NULL,
  pronunciation TEXT,
  meaning TEXT NOT NULL,
  example_sentence TEXT,
  order_index INTEGER NOT NULL, -- Order within the vocabulary
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_shared_words_vocabulary_id ON shared_words(vocabulary_id);
CREATE INDEX IF NOT EXISTS idx_shared_words_order ON shared_words(vocabulary_id, order_index);

-- =====================================================
-- 3. USER VOCABULARIES TABLE
-- =====================================================
-- Stores user's personal vocabulary lists (downloaded from shared)
CREATE TABLE IF NOT EXISTS user_vocabularies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL, -- References auth.users
  name TEXT NOT NULL,
  description TEXT,
  words_per_unit INTEGER NOT NULL DEFAULT 100, -- How many words per unit
  total_words INTEGER NOT NULL DEFAULT 0,
  shared_vocabulary_id UUID REFERENCES shared_vocabularies(id), -- Optional: track source
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster user lookups
CREATE INDEX IF NOT EXISTS idx_user_vocabularies_user_id ON user_vocabularies(user_id);

-- =====================================================
-- 4. USER WORDS TABLE
-- =====================================================
-- Stores individual words in user's vocabulary with learning progress
CREATE TABLE IF NOT EXISTS user_words (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL, -- References auth.users
  vocabulary_id UUID NOT NULL REFERENCES user_vocabularies(id) ON DELETE CASCADE,
  word TEXT NOT NULL,
  pronunciation TEXT,
  meaning TEXT NOT NULL,
  example_sentence TEXT,
  unit INTEGER NOT NULL, -- Which unit this word belongs to
  order_index INTEGER NOT NULL, -- Order within vocabulary
  status TEXT NOT NULL DEFAULT 'learning', -- 'learning', 'mastered', 'graveyard'
  confidence INTEGER NOT NULL DEFAULT 0, -- 0-100
  last_reviewed_at TIMESTAMP WITH TIME ZONE,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_user_words_user_id ON user_words(user_id);
CREATE INDEX IF NOT EXISTS idx_user_words_vocabulary_id ON user_words(vocabulary_id);
CREATE INDEX IF NOT EXISTS idx_user_words_status ON user_words(user_id, status);
CREATE INDEX IF NOT EXISTS idx_user_words_unit ON user_words(vocabulary_id, unit);

-- =====================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE shared_vocabularies ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_vocabularies ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_words ENABLE ROW LEVEL SECURITY;

-- Shared vocabularies: Anyone can read
CREATE POLICY "Anyone can read shared vocabularies"
  ON shared_vocabularies FOR SELECT
  USING (true);

-- Shared words: Anyone can read
CREATE POLICY "Anyone can read shared words"
  ON shared_words FOR SELECT
  USING (true);

-- User vocabularies: Users can only read their own
CREATE POLICY "Users can read their own vocabularies"
  ON user_vocabularies FOR SELECT
  USING (auth.uid() = user_id);

-- User vocabularies: Users can insert their own
CREATE POLICY "Users can insert their own vocabularies"
  ON user_vocabularies FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- User vocabularies: Users can update their own
CREATE POLICY "Users can update their own vocabularies"
  ON user_vocabularies FOR UPDATE
  USING (auth.uid() = user_id);

-- User vocabularies: Users can delete their own
CREATE POLICY "Users can delete their own vocabularies"
  ON user_vocabularies FOR DELETE
  USING (auth.uid() = user_id);

-- User words: Users can only read their own
CREATE POLICY "Users can read their own words"
  ON user_words FOR SELECT
  USING (auth.uid() = user_id);

-- User words: Users can insert their own
CREATE POLICY "Users can insert their own words"
  ON user_words FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- User words: Users can update their own
CREATE POLICY "Users can update their own words"
  ON user_words FOR UPDATE
  USING (auth.uid() = user_id);

-- User words: Users can delete their own
CREATE POLICY "Users can delete their own words"
  ON user_words FOR DELETE
  USING (auth.uid() = user_id);

-- =====================================================
-- 6. SAMPLE DATA
-- =====================================================
-- Insert sample shared vocabulary for testing

INSERT INTO shared_vocabularies (name, description, total_words, category, difficulty_level)
VALUES 
  ('토익 고득점 필수 단어 1200', '토익 700점 이상을 위한 필수 어휘 모음', 1200, 'TOEIC', 'intermediate'),
  ('SAT 기본 어휘 800', 'SAT 시험 대비 기본 어휘', 800, 'SAT', 'intermediate'),
  ('일상 영어 회화 500', '매일 쓰는 영어 표현 500개', 500, 'General English', 'beginner');

-- Get the first vocabulary ID for sample words
DO $$
DECLARE
  vocab_id UUID;
BEGIN
  SELECT id INTO vocab_id FROM shared_vocabularies WHERE name = '토익 고득점 필수 단어 1200' LIMIT 1;
  
  -- Insert sample words
  INSERT INTO shared_words (vocabulary_id, word, pronunciation, meaning, example_sentence, order_index)
  VALUES 
    (vocab_id, 'accommodate', '/əˈkɑːmədeɪt/', '수용하다, 적응시키다', 'The hotel can accommodate up to 500 guests.', 1),
    (vocab_id, 'acquire', '/əˈkwaɪər/', '획득하다, 습득하다', 'She acquired a new skill through practice.', 2),
    (vocab_id, 'adequate', '/ˈædɪkwət/', '적절한, 충분한', 'The salary is adequate for living expenses.', 3),
    (vocab_id, 'adjacent', '/əˈdʒeɪsənt/', '인접한, 이웃한', 'The parking lot is adjacent to the building.', 4),
    (vocab_id, 'allocate', '/ˈæləkeɪt/', '할당하다, 배정하다', 'We need to allocate more resources to this project.', 5),
    (vocab_id, 'anticipate', '/ænˈtɪsɪpeɪt/', '예상하다, 예측하다', 'We anticipate a 20% increase in sales.', 6),
    (vocab_id, 'comply', '/kəmˈplaɪ/', '준수하다, 따르다', 'All employees must comply with safety regulations.', 7),
    (vocab_id, 'comprehend', '/ˌkɑːmprɪˈhend/', '이해하다', 'I could not comprehend the complex instructions.', 8),
    (vocab_id, 'consecutive', '/kənˈsekjətɪv/', '연속적인', 'It rained for five consecutive days.', 9),
    (vocab_id, 'considerable', '/kənˈsɪdərəbl/', '상당한, 많은', 'They made considerable progress this year.', 10),
    (vocab_id, 'demonstrate', '/ˈdemənstreɪt/', '증명하다, 시연하다', 'Please demonstrate how to use this machine.', 11),
    (vocab_id, 'derive', '/dɪˈraɪv/', '이끌어내다, 유래하다', 'The word derives from Latin.', 12),
    (vocab_id, 'duplicate', '/ˈduːplɪkeɪt/', '복제하다, 이중의', 'Please duplicate these documents for the meeting.', 13),
    (vocab_id, 'eliminate', '/ɪˈlɪmɪneɪt/', '제거하다, 없애다', 'We need to eliminate unnecessary expenses.', 14),
    (vocab_id, 'equivalent', '/ɪˈkwɪvələnt/', '동등한, 상당하는', 'The two products are equivalent in quality.', 15),
    (vocab_id, 'establish', '/ɪˈstæblɪʃ/', '설립하다, 확립하다', 'The company was established in 1990.', 16),
    (vocab_id, 'facilitate', '/fəˈsɪlɪteɪt/', '용이하게 하다, 촉진하다', 'Technology can facilitate communication.', 17),
    (vocab_id, 'implement', '/ˈɪmplɪment/', '시행하다, 실행하다', 'We will implement the new policy next month.', 18),
    (vocab_id, 'indicate', '/ˈɪndɪkeɪt/', '나타내다, 지적하다', 'The results indicate a positive trend.', 19),
    (vocab_id, 'maintain', '/meɪnˈteɪn/', '유지하다, 관리하다', 'It is important to maintain good health.', 20);
END $$;

-- =====================================================
-- 7. FUNCTIONS AND TRIGGERS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_shared_vocabularies_updated_at
  BEFORE UPDATE ON shared_vocabularies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_shared_words_updated_at
  BEFORE UPDATE ON shared_words
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_vocabularies_updated_at
  BEFORE UPDATE ON user_vocabularies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_words_updated_at
  BEFORE UPDATE ON user_words
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- DONE!
-- =====================================================
-- All tables, indexes, RLS policies, and sample data created successfully.
-- You can now use the API endpoints to interact with the database.
