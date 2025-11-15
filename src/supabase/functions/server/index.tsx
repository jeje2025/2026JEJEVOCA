import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Helper: Get Supabase client
function getSupabaseClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
}

// Helper: Get Supabase client with Anon Key (for auth verification)
function getSupabaseAnonClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
  );
}

// Helper: Extract user ID from Authorization header
async function getUserIdFromAuth(c: any): Promise<string | null> {
  const authHeader = c.req.header('Authorization');
  if (!authHeader) {
    console.log('⚠️ No Authorization header provided');
    return null;
  }
  
  const token = authHeader.replace('Bearer ', '');
  
  // ✅ Log token prefix for debugging
  console.log('🔑 Received token:', token.substring(0, 20) + '...');
  console.log('🔑 Token length:', token.length);
  
  // Check if this is the anon key (not a user token)
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (token === anonKey) {
    console.log('⚠️ Anon key provided instead of user token');
    return null;
  }
  
  try {
    // ✅ Use ANON client for JWT verification
    const supabase = getSupabaseAnonClient();
    
    console.log('🔍 Verifying JWT with Supabase Auth...');
    
    // Verify the JWT token and get user
    const { data: { user }, error } = await supabase.auth.getUser(token);
    
    if (error) {
      console.error('❌ Auth verification failed:', error.message);
      console.error('❌ Error code:', error.status);
      console.error('❌ Error name:', error.name);
      console.error('❌ Full error:', JSON.stringify(error, null, 2));
      return null;
    }
    
    if (!user) {
      console.error('❌ No user found in token (but no error either)');
      return null;
    }
    
    console.log('✅ Auth verified for user:', user.id);
    return user.id;
  } catch (error: any) {
    console.error('❌ Exception verifying auth token:', error.message || error);
    console.error('❌ Exception type:', typeof error);
    console.error('❌ Exception stack:', error.stack);
    return null;
  }
}

// Helper: Return standardized unauthorized response
function unauthorizedResponse(c: any, message?: string) {
  return c.json({ 
    code: 401,
    message: message || 'Invalid JWT',
    error: '인증이 필요합니다. 다시 로그인해주세요.'
  }, 401);
}

// ✅ Helper: Safely convert array/object to JSON string for DB storage
function toJsonString(data: any): string {
  if (!data) return '';
  if (typeof data === 'string') return data;
  if (Array.isArray(data) || typeof data === 'object') {
    return JSON.stringify(data);
  }
  return String(data);
}

// Health check endpoint
app.get("/make-server-e2f98fad/health", (c) => {
  return c.json({ 
    status: "ok",
    version: "5.0.0-table-based",
    timestamp: new Date().toISOString(),
    message: "✅ Fully table-based, KV removed"
  });
});

// ============================================
// AUTH ENDPOINTS
// ============================================

// Signup endpoint - Create new user
app.post("/make-server-e2f98fad/auth/signup", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password, fullName } = body;

    if (!email || !password || !fullName) {
      return c.json({ error: 'Email, password, and full name are required' }, 400);
    }

    // ✅ Use SERVICE_ROLE_KEY for admin.createUser
    const supabase = getSupabaseClient();

    // Create user with admin API
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
      },
    });

    if (error) {
      console.error('Signup error:', error);
      return c.json({ error: error.message }, 400);
    }

    console.log('✅ User created successfully:', data.user.id);
    return c.json({ user: data.user });
  } catch (error) {
    console.error('❌ Error during signup:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Signin endpoint - Authenticate user
app.post("/make-server-e2f98fad/auth/signin", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password } = body;

    if (!email || !password) {
      return c.json({ error: 'Email and password are required' }, 400);
    }

    // ✅ Use ANON client for signin (must match verification client!)
    const supabase = getSupabaseAnonClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.error('Signin error:', error);
      return c.json({ error: error.message }, 401);
    }

    // ✅ Validate response structure
    if (!data.session || !data.session.access_token) {
      console.error('❌ Invalid session structure:', data);
      return c.json({ error: 'Invalid session response from Supabase' }, 500);
    }

    console.log('✅ User signed in successfully:', data.user.id);
    console.log('🔑 Generated access token:', data.session.access_token.substring(0, 20) + '...');
    
    return c.json({
      user: data.user,
      session: data.session,
    });
  } catch (error) {
    console.error('❌ Error during signin:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Verify token endpoint - Check if token is still valid
app.get("/make-server-e2f98fad/auth/verify", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    if (!authHeader) {
      return c.json({ error: 'No authorization header' }, 401);
    }

    const token = authHeader.replace('Bearer ', '');
    const supabase = getSupabaseClient();

    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      console.log('❌ Token verification failed');
      return c.json({ error: 'Invalid or expired token' }, 401);
    }

    console.log('✅ Token verified for user:', user.id);
    return c.json({ 
      valid: true,
      user: {
        id: user.id,
        email: user.email,
      }
    });
  } catch (error) {
    console.error('❌ Error during token verification:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// ============================================
// SHARED VOCABULARY ENDPOINTS (PUBLIC)
// ============================================

// Get all shared vocabularies
app.get("/make-server-e2f98fad/shared-vocabularies", async (c) => {
  try {
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('shared_vocabularies')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    console.log(`📚 Fetched ${data.length} shared vocabularies`);
    return c.json({ vocabularies: data });
  } catch (error) {
    console.error('❌ Error fetching shared vocabularies:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Get words for a specific shared vocabulary
app.get("/make-server-e2f98fad/shared-vocabulary/:id/words", async (c) => {
  try {
    const id = c.req.param('id');
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('shared_words')
      .select('*')
      .eq('vocabulary_id', id)
      .order('order_index', { ascending: true });

    if (error) throw error;

    console.log(`📖 Fetched ${data.length} words for vocabulary ${id}`);
    return c.json({ words: data });
  } catch (error) {
    console.error('❌ Error fetching shared vocabulary words:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// ============================================
// USER VOCABULARY ENDPOINTS
// ============================================

// Get all user vocabularies
app.get("/make-server-e2f98fad/user-vocabularies", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('user_vocabularies')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    console.log(`📚 Fetched ${data.length} user vocabularies for user ${userId}`);
    return c.json({ vocabularies: data });
  } catch (error) {
    console.error('❌ Error fetching user vocabularies:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Create user vocabulary from shared vocabulary (old endpoint compatibility)
app.post("/make-server-e2f98fad/user-vocabulary", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const body = await c.req.json();
    const { shared_vocabulary_id, selected_word_ids, title, category, level } = body;

    if (!shared_vocabulary_id || !selected_word_ids || !title) {
      return c.json({ error: 'shared_vocabulary_id, selected_word_ids, and title are required' }, 400);
    }

    const supabase = getSupabaseClient();
    const vocabId = `vocab_${Date.now()}`;

    // Create user vocabulary
    const { data: vocabulary, error: vocabError } = await supabase
      .from('user_vocabularies')
      .insert({
        id: vocabId,
        user_id: userId,
        shared_vocabulary_id,
        title,
        category: category || 'General',
        level: level || 'Beginner',
        total_words: selected_word_ids.length,
      })
      .select()
      .single();

    if (vocabError) throw vocabError;

    // Fetch selected words from shared vocabulary
    const { data: sharedWords, error: wordsError } = await supabase
      .from('shared_words')
      .select('*')
      .eq('vocabulary_id', shared_vocabulary_id)
      .in('id', selected_word_ids);

    if (wordsError) throw wordsError;

    // Create user words
    const userWords = sharedWords.map((word: any, index: number) => ({
      id: `${vocabId}_word_${index + 1}`,
      user_id: userId,
      vocabulary_id: vocabId,
      shared_word_id: word.id,
      word: word.word,
      meaning: word.meaning,
      pronunciation: word.pronunciation || '',
      derivatives: toJsonString(word.derivatives),
      synonyms: toJsonString(word.synonyms),
      antonyms: toJsonString(word.antonyms),
      example_sentence: word.example_sentence || word.example || '',
      translation: word.translation || '',
      etymology: word.etymology || '',
      unit_number: Math.floor(index / 10) + 1,
      order_index: index + 1,
      confidence: 0,
      is_starred: false,
      is_graveyard: false,
      is_wrong_answer: false,
    }));

    const { error: insertError } = await supabase
      .from('user_words')
      .insert(userWords);

    if (insertError) throw insertError;

    console.log(`✅ Created user vocabulary ${vocabId} with ${userWords.length} words`);
    return c.json({ vocabulary });
  } catch (error) {
    console.error('❌ Error creating user vocabulary:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Get words for a specific user vocabulary
app.get("/make-server-e2f98fad/user-vocabulary/:id/words", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const id = c.req.param('id');
    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('user_words')
      .select('*')
      .eq('vocabulary_id', id)
      .eq('user_id', userId)
      .order('order_index', { ascending: true });

    if (error) throw error;

    // ✅ Transform DB column names to frontend-friendly format
    const transformedWords = data.map(word => ({
      ...word,
      derivatives: typeof word.derivatives === 'string' 
        ? (word.derivatives ? JSON.parse(word.derivatives) : [])
        : (word.derivatives || []),
    }));

    console.log(`📖 Fetched ${transformedWords.length} words for user vocabulary ${id}`);
    return c.json({ words: transformedWords });
  } catch (error) {
    console.error('❌ Error fetching user vocabulary words:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Update word state
app.put("/make-server-e2f98fad/user-vocabulary/:vocabId/word/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const vocabId = c.req.param('vocabId');
    const wordId = c.req.param('wordId');
    const body = await c.req.json();

    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('user_words')
      .update(body)
      .eq('id', wordId)
      .eq('vocabulary_id', vocabId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    console.log(`✅ Updated word ${wordId} in vocabulary ${vocabId}`);
    return c.json({ word: data });
  } catch (error) {
    console.error('❌ Error updating word:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Delete user vocabulary
app.delete("/make-server-e2f98fad/user-vocabularies/:id", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const id = c.req.param('id');
    const supabase = getSupabaseClient();
    
    const { error } = await supabase
      .from('user_vocabularies')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw error;

    console.log(`🗑️ Deleted user vocabulary ${id}`);
    return c.json({ success: true });
  } catch (error) {
    console.error('❌ Error deleting user vocabulary:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Delete user vocabularies by category
app.delete("/make-server-e2f98fad/user-vocabularies/category/:category", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const category = c.req.param('category');
    const supabase = getSupabaseClient();
    
    const { error } = await supabase
      .from('user_vocabularies')
      .delete()
      .eq('category', category)
      .eq('user_id', userId);

    if (error) throw error;

    console.log(`🗑️ Deleted all user vocabularies in category ${category}`);
    return c.json({ success: true });
  } catch (error) {
    console.error('❌ Error deleting user vocabularies by category:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Get single user vocabulary details (for quiz)
app.get("/make-server-e2f98fad/user-vocabularies/:id", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const id = c.req.param('id');
    const supabase = getSupabaseClient();
    
    // Get vocabulary details
    const { data: vocabulary, error: vocabError } = await supabase
      .from('user_vocabularies')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (vocabError) throw vocabError;

    if (!vocabulary) {
      // Check if this is a shared vocabulary
      const { data: sharedVocab } = await supabase
        .from('shared_vocabularies')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      
      if (sharedVocab) {
        return c.json({ 
          error: 'This is a shared vocabulary. Please add it to your collection first.',
          isSharedVocabulary: true
        }, 403);
      }
      
      return c.json({ error: 'Vocabulary not found' }, 404);
    }

    // Get words
    const { data: words, error: wordsError } = await supabase
      .from('user_words')
      .select('*')
      .eq('vocabulary_id', id)
      .eq('user_id', userId)
      .order('order_index', { ascending: true });

    if (wordsError) throw wordsError;

    // Group words into units
    const units: { [key: number]: any[] } = {};
    (words || []).forEach(word => {
      const unitNumber = word.unit_number || 1;
      if (!units[unitNumber]) {
        units[unitNumber] = [];
      }
      units[unitNumber].push(word);
    });

    const unitsArray = Object.keys(units).map(unitNum => ({
      unitNumber: parseInt(unitNum),
      words: units[parseInt(unitNum)]
    }));

    console.log(`📚 Fetched vocabulary ${id} with ${(words || []).length} words in ${unitsArray.length} units`);
    return c.json({ 
      vocabulary,
      units: unitsArray,
      words: words || []
    });
  } catch (error) {
    console.error('❌ Error fetching user vocabulary details:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Update user vocabulary (rename)
app.put("/make-server-e2f98fad/user-vocabularies/:id", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const id = c.req.param('id');
    const body = await c.req.json();
    const { title } = body;

    if (!title) {
      return c.json({ error: 'title is required' }, 400);
    }

    const supabase = getSupabaseClient();
    
    const { data, error } = await supabase
      .from('user_vocabularies')
      .update({ title })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    console.log(`✅ Updated vocabulary ${id} title to "${title}"`);
    return c.json({ vocabulary: data });
  } catch (error) {
    console.error('❌ Error updating vocabulary:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// Add shared vocabulary to user's collection
app.post("/make-server-e2f98fad/user-vocabularies/add-shared", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    const body = await c.req.json();
    const { sharedVocabularyId, selectedWordIds } = body;

    if (!sharedVocabularyId) {
      return c.json({ error: 'sharedVocabularyId is required' }, 400);
    }

    const supabase = getSupabaseClient();

    // Get shared vocabulary details
    const { data: sharedVocab, error: vocabError } = await supabase
      .from('shared_vocabularies')
      .select('*')
      .eq('id', sharedVocabularyId)
      .single();

    if (vocabError) throw vocabError;

    const vocabId = `vocab_${Date.now()}`;

    // Create user vocabulary
    const { data: vocabulary, error: createError } = await supabase
      .from('user_vocabularies')
      .insert({
        id: vocabId,
        user_id: userId,
        shared_vocabulary_id: sharedVocabularyId,
        title: sharedVocab.title,
        category: sharedVocab.category,
        level: sharedVocab.level,
        total_words: selectedWordIds ? selectedWordIds.length : sharedVocab.total_words,
      })
      .select()
      .single();

    if (createError) throw createError;

    // Get words to copy
    let query = supabase
      .from('shared_words')
      .select('*')
      .eq('vocabulary_id', sharedVocabularyId)
      .order('order_index', { ascending: true });

    if (selectedWordIds && selectedWordIds.length > 0) {
      query = query.in('id', selectedWordIds);
    }

    const { data: sharedWords, error: wordsError } = await query;

    if (wordsError) throw wordsError;

    // Create user words
    const userWords = sharedWords.map((word: any, index: number) => ({
      id: `${vocabId}_word_${index + 1}`,
      user_id: userId,
      vocabulary_id: vocabId,
      shared_word_id: word.id,
      word: word.word,
      meaning: word.meaning,
      pronunciation: word.pronunciation || '',
      derivatives: toJsonString(word.derivatives),
      synonyms: toJsonString(word.synonyms),
      antonyms: toJsonString(word.antonyms),
      example_sentence: word.example_sentence || word.example || '',
      translation: word.translation || '',
      etymology: word.etymology || '',
      unit_number: Math.floor(index / 10) + 1,
      order_index: index + 1,
      confidence: 0,
      is_starred: false,
      is_graveyard: false,
      is_wrong_answer: false,
    }));

    const { error: insertError } = await supabase
      .from('user_words')
      .insert(userWords);

    if (insertError) throw insertError;

    console.log(`✅ Added shared vocabulary ${sharedVocabularyId} to user ${userId} with ${userWords.length} words`);
    return c.json({ vocabulary, success: true });
  } catch (error) {
    console.error('❌ Error adding shared vocabulary:', error);
    return c.json({ error: String(error) }, 500);
  }
});

// ============================================
// STARRED/GRAVEYARD/WRONG ANSWERS ENDPOINTS
// ============================================

app.get("/make-server-e2f98fad/starred", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').select('*').eq('user_id', userId).eq('is_starred', true).order('created_at', { ascending: false });
    if (error) throw error;
    console.log(`⭐ Fetched ${data.length} starred words`);
    return c.json({ words: data });
  } catch (error) {
    console.error('❌ Error:', error);
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/starred/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const wordId = c.req.param('wordId');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').update({ is_starred: true }).eq('id', wordId).eq('user_id', userId).select().single();
    if (error) throw error;
    return c.json({ word: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.delete("/make-server-e2f98fad/starred/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const wordId = c.req.param('wordId');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').update({ is_starred: false }).eq('id', wordId).eq('user_id', userId).select().single();
    if (error) throw error;
    return c.json({ word: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.get("/make-server-e2f98fad/graveyard", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').select('*').eq('user_id', userId).eq('is_graveyard', true).order('created_at', { ascending: false });
    if (error) throw error;
    return c.json({ words: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/graveyard/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const wordId = c.req.param('wordId');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').update({ is_graveyard: true, is_starred: false, is_wrong_answer: false }).eq('id', wordId).eq('user_id', userId).select().single();
    if (error) throw error;
    return c.json({ word: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.delete("/make-server-e2f98fad/graveyard/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const wordId = c.req.param('wordId');
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('user_words').delete().eq('id', wordId).eq('user_id', userId);
    if (error) throw error;
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.get("/make-server-e2f98fad/wrong-answers", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').select('*').eq('user_id', userId).eq('is_wrong_answer', true).order('created_at', { ascending: false });
    if (error) throw error;
    return c.json({ words: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/wrong-answers/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const wordId = c.req.param('wordId');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').update({ is_wrong_answer: true }).eq('id', wordId).eq('user_id', userId).select().single();
    if (error) throw error;
    return c.json({ word: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.delete("/make-server-e2f98fad/wrong-answers/:wordId", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const wordId = c.req.param('wordId');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_words').update({ is_wrong_answer: false }).eq('id', wordId).eq('user_id', userId).select().single();
    if (error) throw error;
    return c.json({ word: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// ============================================
// ADMIN ENDPOINTS
// ============================================

app.get("/make-server-e2f98fad/admin/shared-vocabularies", async (c) => {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('shared_vocabularies').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return c.json({ vocabularies: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/admin/shared-vocabularies", async (c) => {
  try {
    const body = await c.req.json();
    const { title, category, level, difficulty_level, words, description } = body;
    if (!title || !category || !words) {
      return c.json({ error: 'title, category, and words are required' }, 400);
    }
    const supabase = getSupabaseClient();
    const vocabId = `vocab_${Date.now()}`;
    const { data: vocabulary, error: vocabError } = await supabase.from('shared_vocabularies').insert({
      id: vocabId, title, category, level: level || difficulty_level || 'Beginner', description: description || '', total_words: words.length,
    }).select().single();
    if (vocabError) throw vocabError;
    
    // Map frontend field names to DB schema
    const sharedWords = words.map((word: any, index: number) => ({
      id: `${vocabId}_word_${index + 1}`,
      vocabulary_id: vocabId,
      word: word.word,
      meaning: word.meaning,
      pronunciation: word.pronunciation || '',
      derivatives: toJsonString(word.derivatives),
      synonyms: toJsonString(word.synonyms),
      antonyms: toJsonString(word.antonyms),
      example_sentence: word.example_sentence || word.example || '',
      translation: word.translation || '',
      etymology: word.etymology || '',
      order_index: index + 1,
    }));
    
    const { error: wordsError } = await supabase.from('shared_words').insert(sharedWords);
    if (wordsError) throw wordsError;
    console.log(`✅ [ADMIN] Created ${vocabId} with ${words.length} words`);
    return c.json({ vocabulary });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.delete("/make-server-e2f98fad/admin/shared-vocabularies/:id", async (c) => {
  try {
    const id = c.req.param('id');
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('shared_vocabularies').delete().eq('id', id);
    if (error) throw error;
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.get("/make-server-e2f98fad/admin/stats", async (c) => {
  try {
    const supabase = getSupabaseClient();
    const { count: totalVocabularies } = await supabase.from('shared_vocabularies').select('*', { count: 'exact', head: true });
    const { data: usersData } = await supabase.from('user_vocabularies').select('user_id');
    const activeUsers = new Set(usersData?.map(u => u.user_id) || []).size;
    const { count: totalDownloads } = await supabase.from('user_vocabularies').select('*', { count: 'exact', head: true });
    return c.json({ stats: { totalVocabularies: totalVocabularies || 0, totalDownloads: totalDownloads || 0, activeUsers, avgRating: '4.8' } });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.get("/make-server-e2f98fad/admin/categories", async (c) => {
  try {
    const supabase = getSupabaseClient();
    const { data } = await supabase.from('shared_vocabularies').select('category');
    const categoriesSet = new Set<string>();
    data?.forEach(item => { if (item.category) categoriesSet.add(item.category); });
    const categories = Array.from(categoriesSet).map(name => ({ id: name.toLowerCase().replace(/\s+/g, '_'), name, enabled: true, order: 0 }));
    return c.json({ categories });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/admin/categories", async (c) => {
  try {
    const { name } = await c.req.json();
    if (!name) return c.json({ error: 'name is required' }, 400);
    return c.json({ category: { id: name.toLowerCase().replace(/\s+/g, '_'), name, enabled: true, order: 0 } });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.put("/make-server-e2f98fad/admin/categories", async (c) => {
  try {
    const { id, name, enabled } = await c.req.json();
    return c.json({ category: { id, name: name || id, enabled: enabled !== undefined ? enabled : true, order: 0 } });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.delete("/make-server-e2f98fad/admin/categories/:id", async (c) => {
  return c.json({ success: true });
});

// ============================================
// VOCABULARY CREATION ENDPOINTS
// ============================================

app.get("/make-server-e2f98fad/my-own-units", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_vocabularies').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return c.json({ vocabularies: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// Get user vocabularies (for My Own section)
app.get("/make-server-e2f98fad/my-vocabularies", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('user_vocabularies').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return c.json({ vocabularies: data });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/save-vocabulary", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const { title, category, level, words } = await c.req.json();
    if (!title || !words || words.length === 0) {
      return c.json({ error: 'Title and words are required' }, 400);
    }
    const supabase = getSupabaseClient();
    const vocabId = `vocab_${Date.now()}`;
    
    const { data: vocabulary, error: vocabError } = await supabase.from('user_vocabularies').insert({
      id: vocabId, user_id: userId, title, category: category || 'My Vocabularies', level: level || 'Beginner', total_words: words.length,
    }).select().single();
    if (vocabError) throw vocabError;
    
    const userWords = words.map((word: any, index: number) => ({
      id: `${vocabId}_word_${index + 1}`,
      user_id: userId,
      vocabulary_id: vocabId,
      word: word.word,
      meaning: word.meaning,
      pronunciation: word.pronunciation || '',
      derivatives: toJsonString(word.derivatives),
      synonyms: toJsonString(word.synonyms),
      antonyms: toJsonString(word.antonyms),
      example_sentence: word.example || '',
      translation: word.translation || '',
      etymology: word.etymology || '',
      unit_number: Math.floor(index / 10) + 1,
      order_index: index + 1,
      confidence: 0,
      is_starred: false,
      is_graveyard: false,
      is_wrong_answer: false,
    }));
    
    const { error: insertError } = await supabase.from('user_words').insert(userWords);
    if (insertError) throw insertError;
    console.log(`✅ Saved ${vocabId} with ${words.length} words`);
    return c.json({ vocabulary, success: true });
  } catch (error) {
    console.error('❌ Error:', error);
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/add-words-to-vocabulary", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const { vocabularyId, words } = await c.req.json();
    if (!vocabularyId || !words || words.length === 0) {
      return c.json({ error: 'vocabularyId and words are required' }, 400);
    }
    const supabase = getSupabaseClient();
    const { count: currentCount } = await supabase.from('user_words').select('*', { count: 'exact', head: true }).eq('vocabulary_id', vocabularyId).eq('user_id', userId);
    const startIndex = currentCount || 0;
    
    const userWords = words.map((word: any, index: number) => ({
      id: `${vocabularyId}_word_${startIndex + index + 1}`,
      user_id: userId,
      vocabulary_id: vocabularyId,
      word: word.word,
      meaning: word.meaning,
      pronunciation: word.pronunciation || '',
      derivatives: toJsonString(word.derivatives),
      synonyms: toJsonString(word.synonyms),
      antonyms: toJsonString(word.antonyms),
      example_sentence: word.example || '',
      translation: word.translation || '',
      etymology: word.etymology || '',
      unit_number: Math.floor((startIndex + index) / 10) + 1,
      order_index: startIndex + index + 1,
      confidence: 0,
      is_starred: false,
      is_graveyard: false,
      is_wrong_answer: false,
    }));
    
    const { error: insertError } = await supabase.from('user_words').insert(userWords);
    if (insertError) throw insertError;
    await supabase.from('user_vocabularies').update({ total_words: startIndex + words.length }).eq('id', vocabularyId).eq('user_id', userId);
    console.log(`✅ Added ${words.length} words to ${vocabularyId}`);
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// ============================================
// AI ENDPOINTS
// ============================================

app.post("/make-server-e2f98fad/generate-vocabulary-batch", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    
    const { words } = await c.req.json();
    if (!words || !Array.isArray(words) || words.length === 0) {
      return c.json({ error: 'Words array is required' }, 400);
    }

    const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
    if (!GEMINI_API_KEY) {
      return c.json({ error: 'GEMINI_API_KEY not configured' }, 500);
    }

    console.log(`🤖 Generating AI data for ${words.length} words...`);

    // Build the word list for the prompt
    const wordList = words.map((w: any, i: number) => `${i + 1}. "${w.word}"`).join('\n');

    // Enhanced prompt with strict requirements
    const prompt = `You are an expert vocabulary educator. Generate comprehensive vocabulary data for EACH word below.

WORD LIST (${words.length} words):
${wordList}

CRITICAL INSTRUCTIONS:
Return a JSON array with EXACTLY ${words.length} objects, one for each word in the EXACT SAME ORDER as listed above.

Each object MUST have EXACTLY these 10 fields:

1. "word" (string): The exact word from the list (unchanged)

2. "pronunciation" (string): IPA notation with forward slashes
   - Single word: "/mɪˈtɪkjʊləs/"
   - Phrase: "/kənˈtɪndʒənt ɒn/"
   - Must include stress marks (ˈ for primary, ˌ for secondary)

3. "partOfSpeech" (string): Korean grammatical term
   - For single words: "n." (명사), "v." (동사), "adj." (형용사), "adv." (부사), "prep." (전치사), "conj." (접속사)
   - For phrases: "구" (phrase), "숙어" (idiom), "구동사" (phrasal verb)

4. "meaning" (string): Clear Korean translation
   - Include 2-3 meanings separated by commas if applicable
   - Example: "꼼꼼한, 세심한, 세밀한"

5. "synonyms" (array of strings): Exactly 4-5 English synonyms or similar expressions
   - Example: ["careful", "precise", "thorough", "painstaking", "scrupulous"]

6. "antonyms" (array of strings): Exactly 2-3 English antonyms or opposite expressions
   - Example: ["careless", "sloppy", "negligent"]

7. "derivatives" (array of objects): Exactly 2-3 related word forms
   - Format: [{"word": "derivative", "meaning": "한글 뜻"}]
   - Example: [{"word": "meticulously", "meaning": "꼼꼼하게"}, {"word": "meticulousness", "meaning": "꼼꼼함"}]

8. "example" (string): Natural English sentence (12-20 words)
   - Must clearly demonstrate the word's usage
   - Intermediate level (B1-B2)
   - Practical and memorable context

9. "translation" (string): Korean translation of the example sentence
   ⚠️ EXTREMELY IMPORTANT: The original word MUST appear in ENGLISH within the Korean translation
   
   CORRECT ✅: "그 건축가는 현대 미술관을 설계할 때 극도로 meticulous했다"
   WRONG ❌: "그 건축가는 현대 미술관을 설계할 때 극도로 꼼꼼했다"
   
   The word must stay in English to help learners recognize it in context!

10. "etymology" (string): Engaging explanation in Korean (2-3 sentences)
    - Structure: "[단어]는 [언어] [원어](의미)에서 유래했어요. [역사적 발전 과정]. [현재 의미와 사용법]! [이모지]"
    - Must be interesting and help with memorization
    - Always end with ONE relevant emoji
    - Example: "meticulous는 라틴어 'metus'(두려움)에서 유래했어요. 16세기에는 '지나치게 두려워하는'이라는 부정적 의미였지만, 시간이 지나며 '실수를 두려워해 매우 신중한'이라는 긍정적 의미로 변화했습니다. 현재는 완벽을 추구하는 꼼꼼함을 표현할 때 사용해요! ✨"

PERFECT EXAMPLE OUTPUT:
[
  {
    "word": "meticulous",
    "pronunciation": "/mɪˈtɪkjʊləs/",
    "partOfSpeech": "adj.",
    "meaning": "꼼꼼한, 세심한, 철저한",
    "synonyms": ["careful", "precise", "thorough", "painstaking", "scrupulous"],
    "antonyms": ["careless", "sloppy", "negligent"],
    "derivatives": [
      {"word": "meticulously", "meaning": "꼼꼼하게"},
      {"word": "meticulousness", "meaning": "꼼꼼함, 세심함"}
    ],
    "example": "The forensic scientist was incredibly meticulous when examining every detail of the crime scene evidence",
    "translation": "법의학 과학자는 범죄 현장 증거의 모든 세부사항을 조사할 때 믿을 수 없을 정도로 meticulous했다",
    "etymology": "meticulous는 라틴어 'metus'(두려움)에서 유래했어요. 16세기에는 '지나치게 두려워하는'이라는 부정적 의미였지만, 시간이 지나며 '실수를 두려워해 매우 신중한'이라는 긍정적 의미로 변화했습니다. 현재는 완벽을 추구하는 꼼꼼함을 표현할 때 사용해요! ✨"
  }
]

STRICT REQUIREMENTS:
✅ Return ONLY the JSON array - no markdown, no explanation
✅ All 10 fields are REQUIRED for every word
✅ Arrays must have the exact number of items specified
✅ The original word MUST appear in English in the "translation" field
✅ Etymology must be 2-3 sentences with engaging storytelling
✅ No markdown formatting (**, __, etc.) anywhere
✅ Proper JSON formatting with correct quotes and commas

Generate the complete JSON array now:`;

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 8000,
            topK: 20,
            topP: 0.8,
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API error:', errorText);
      return c.json({ error: 'AI generation failed', details: errorText }, 500);
    }

    const data = await response.json();
    const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // Parse JSON from response
    let results = [];
    try {
      // Remove markdown code blocks if present
      const cleanText = generatedText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      results = JSON.parse(cleanText);
    } catch (parseError) {
      console.error('Failed to parse AI response:', generatedText);
      return c.json({ error: 'Failed to parse AI response' }, 500);
    }

    console.log(`✅ Generated data for ${results.length} words`);
    return c.json({ results });

  } catch (error) {
    console.error('❌ Batch generation error:', error);
    return c.json({ error: String(error) }, 500);
  }
});

app.post("/make-server-e2f98fad/ai-chat", async (c) => {
  try {
    const { conversationHistory } = await c.req.json();
    if (!conversationHistory || !Array.isArray(conversationHistory)) {
      return c.json({ error: 'conversationHistory is required' }, 400);
    }
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return c.json({ error: 'GEMINI_API_KEY not configured' }, 500);
    
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: conversationHistory, generationConfig: { temperature: 0.7, maxOutputTokens: 1000 } })
      }
    );
    const data = await response.json();
    const message = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Sorry, I could not generate a response.';
    return c.json({ message });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// ============================================
// USER PROGRESS ENDPOINTS
// ============================================

app.get("/make-server-e2f98fad/user-progress", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const supabase = getSupabaseClient();
    const { count } = await supabase.from('user_vocabularies').select('*', { count: 'exact', head: true }).eq('user_id', userId);
    return c.json({ progress: { streakCount: 0, lastActiveDate: new Date().toISOString(), currentProgress: 0, totalQuizzesCompleted: count || 0, completedStages: [] } });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

app.put("/make-server-e2f98fad/user-progress", async (c) => {
  try {
    const userId = await getUserIdFromAuth(c);
    if (!userId) return unauthorizedResponse(c);
    const body = await c.req.json();
    return c.json({ progress: body });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

Deno.serve(app.fetch);