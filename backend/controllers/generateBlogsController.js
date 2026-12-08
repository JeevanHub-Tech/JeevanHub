// generateBlogsController.js

const AIBlog = require('../models/AIBlog');
const Blogs = require('../models/Blog'); // Assuming Blogs is the old model
const { JSDOM } = require('jsdom');
const createDOMPurify = require('dompurify');
const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

// Helper function
const convertMarkdownToHtml = async (markdownText) => {
    // Dynamically import 'marked'
    const { marked } = await import('marked');

    marked.setOptions({
        gfm: true,
        breaks: true,
    });

    // 1. Convert Markdown to HTML
    const rawHtml = marked(markdownText);

    // 2. Sanitize the HTML for security
    const cleanHtml = DOMPurify.sanitize(rawHtml, {
        ADD_TAGS: ['iframe', 'video', 'style'],
        ADD_ATTR: ['allowfullscreen', 'frameborder', 'style', 'data-youtube-video', 'width', 'height', 'src'],
    });

    return cleanHtml;
};

// Webhook endpoint
exports.generateBlogs = async (req, res) => {
    try {
        console.log("Incoming blog:", req.body);

        // Ensure we still require content.text for the incoming Markdown
        const { title, url, content, tags, timestamp } = req.body;

        if (req.user.role !== 'doctor' && req.user.role !== 'admin') {
            return res.status(403).json({ error: "Access denied. Only doctors and admins can generate blogs." });
        }

        if (!title || !url || !content?.text) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        // Construct user from req.user securely (C4-6)
        const user = {
            userId: req.user._id,
            name: `${req.user.firstName} ${req.user.lastName}`
        };

        // --- CONVERSION & SANITIZATION STEP ---
        const cleanHtml = await convertMarkdownToHtml(content.text);

        // 3. Prepare the content object to match the schema { html: '...' }
        const updatedContent = {
            // Spread to keep images, videos, links, embeds arrays
            ...content,
            // FIX: Use 'html' to match the schema
            html: cleanHtml,
            // Optional: Delete 'text' to prevent it from being saved, 
            // as it's no longer defined in the schema.
            text: undefined
        };

        // 4. Save the document
        await AIBlog.create({
            title,
            url,
            content: updatedContent,
            tags: tags || [],
            user,
            timestamp: timestamp ? new Date(timestamp) : Date.now()
        });

        res.status(201).json({ message: "AI Blog saved successfully!" });
    } catch (err) {
        console.error("Error saving AI Blog:", err);
        res.status(500).json({ error: "Server error while saving blog" });
    }
};

// GET all blogs (both AI and normal)
exports.getAllBlogs = async (req, res) => {
    try {
        console.log("Fetching all blogs...>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>");
        const aiBlogsPromise = AIBlog.find({})
            .sort({ timestamp: -1 })
            .lean();

        const normalBlogsPromise = Blogs.find({})
            .sort({ date: -1 })
            .lean();

        const [aiBlogs, normalBlogs] = await Promise.all([aiBlogsPromise, normalBlogsPromise]);

        const getYoutubeIdFromHtml = (html = '') => {
            const match = String(html).match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{6,})/i);
            return match ? match[1] : null;
        };

        const normalizedNormalBlogs = normalBlogs.map(blog => {
            const isVideo = /<iframe|<video/i.test(blog.description || '');
            const youtubeId = isVideo ? getYoutubeIdFromHtml(blog.description) : null;
            return {
                _id: blog._id,
                title: blog.title,
                description: blog.description, // <-- Normal Tiptap/Lexical HTML content
                date: blog.date,
                authorName: blog.authorName,
                category: blog.category,
                type: isVideo ? 'Video' : 'normal',
                image: blog.image || (youtubeId ? `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg` : null),
            };
        });

        const getYoutubeId = (blog) => {
            const embed = (blog.content?.embeds || []).find((e) => e.type === 'youtube' && e.embedCode);
            if (embed) return embed.embedCode;
            const videoUrl = blog.content?.videos?.[0]?.url || '';
            const match = videoUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
            return match ? match[1] : null;
        };

        const normalizedAIBlogs = aiBlogs.map(blog => {
            const isVideo = Boolean(blog.content?.videos?.length) ||
                Boolean(blog.content?.embeds?.some((e) => e.type === 'youtube')) ||
                /<iframe|<video/i.test(blog.content?.html || '');
            const youtubeId = isVideo ? getYoutubeId(blog) : null;

            return {
                _id: blog._id,
                title: blog.title,
                url: blog.url,
                category: (blog.tags || []).join(', '),
                tags: blog.tags || [],
                description: blog.content?.html || '',
                date: blog.timestamp,
                authorName: blog.user?.name || 'Admin',
                type: isVideo ? 'Video' : 'ai',
                videos: blog.content?.videos || [],
                embeds: blog.content?.embeds || [],
                image: blog.content?.images?.[0]?.url || (youtubeId ? `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg` : null),
            };
        });

        const allBlogs = [...normalizedAIBlogs, ...normalizedNormalBlogs];

        // Ensure date field is consistently a Date object for safe sorting
        allBlogs.sort((a, b) => {
            const dateA = a.date ? new Date(a.date).getTime() : 0;
            const dateB = b.date ? new Date(b.date).getTime() : 0;
            return dateB - dateA;
        });


        res.status(200).json({
            success: true,
            count: allBlogs.length,
            blogs: allBlogs
        });

    } catch (err) {
        console.error("Error fetching All Blogs:", err);
        res.status(500).json({ error: "Server error while fetching blogs" });
    }
};

// DELETE a blog by ID
exports.deleteBlog = async (req, res) => {
    const { id } = req.params;

    try {
        let doc = null;
        let modelName = null;

        doc = await AIBlog.findById(id);
        if (doc) {
            modelName = 'AIBlog';
        } else {
            doc = await Blogs.findById(id);
            if (doc) {
                modelName = 'Blog';
            }
        }

        if (!doc) {
            return res.status(404).json({ message: "Blog not found in either collection." });
        }

        const ownerId = modelName === 'AIBlog' ? doc.user?.userId : doc.authorId;
        if (String(ownerId) !== String(req.user._id) && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Not authorized to delete this blog' });
        }

        await doc.deleteOne();

        res.status(200).json({
            message: `Blog deleted successfully from the ${modelName} collection.`,
            deletedId: id
        });
        
    } catch (error) {
        // Log the error for debugging purposes
        console.error("Error deleting Blog from both collections:", error);
        
        // Respond with a 500 status
        res.status(500).json({ 
            error: "Server error while attempting to delete blog.",
            details: error.message 
        });
    }
};

// UPDATE a blog by ID
exports.updateBlog = async (req, res) => {
    const { id } = req.params;
    const updateData = req.body;

    try {
        let existing = await AIBlog.findById(id);
        let modelName = existing ? 'AIBlog' : null;
        if (!existing) {
            existing = await Blogs.findById(id);
            modelName = existing ? 'Blog' : null;
        }

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Blog not found in either collection."
            });
        }

        const ownerId = modelName === 'AIBlog' ? existing.user?.userId : existing.authorId;
        if (String(ownerId) !== String(req.user._id) && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Not authorized to update this blog' });
        }

        if (updateData.content && updateData.content.text) {
            const cleanHtml = await convertMarkdownToHtml(updateData.content.text);
            updateData.content.html = cleanHtml;
            updateData.content.text = undefined;
        }

        const Model = modelName === 'AIBlog' ? AIBlog : Blogs;
        const updatedBlog = await Model.findByIdAndUpdate(id, updateData, {
            new: true,
            runValidators: true,
        });

        res.status(200).json({
            success: true,
            message: "Blog updated successfully!",
            blog: updatedBlog
        });

    } catch (error) {
        console.error("Error updating AI Blog:", error);
        res.status(500).json({
            success: false,
            message: "Server error while updating blog.",
            error: error.message
        });
    }
};
