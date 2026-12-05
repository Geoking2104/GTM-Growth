# GTM Growth's bilingual Knowledge Base article. A single topic keeps replies together.
module CommunitySkillsGuide
  KEY = "gtm_growth_native_skills_guide"
  EN_TITLE = "12 workflows for SEO and AI visibility in GTM Growth"
  FR_TITLE = "12 méthodes pour le SEO et la visibilité IA dans GTM Growth"

  def self.publish(category, actor)
    en = File.read(File.join(__dir__, "skills-guide.en.md"), encoding: "UTF-8").strip
    fr = File.read(File.join(__dir__, "skills-guide.fr.md"), encoding: "UTF-8").strip
    category.lock!
    marker = TopicCustomField.find_by(name: KEY, value: "1")
    if marker
      topic = marker.topic
      raise "Managed skills topic is unavailable or moved" unless topic && topic.category_id == category.id && topic.visible?
    else
      # Adopt the original system-authored guide by its stable title in the
      # managed category, preserving topic ID and replies. Never adopt user posts.
      candidates = Topic.where(category_id: category.id, title: EN_TITLE, user_id: actor.id).limit(2).to_a
      raise "Multiple matching managed skills topics" if candidates.size > 1
      topic = candidates.first
      if topic
        raise "Managed skills topic is unavailable" unless topic.visible? && topic.first_post&.user_id == actor.id
      else
        post = PostCreator.create!(actor, title: EN_TITLE, category: category.id, tags: %w[seo geo ai-visibility], raw: en)
        topic = post.topic
      end
      topic.custom_fields[KEY] = "1"
      topic.save_custom_fields
    end

    unless CommunityLocalization.system_topic?(topic, actor)
      warn "Preserving editorial changes to the skills guide at /t/#{topic.id}"
      return topic
    end

    post = topic.first_post
    if post.raw != en || topic.title != EN_TITLE
      revised = post.revise(actor, { raw: en, title: EN_TITLE }, bypass_bump: true, expected_raw: post.raw)
      raise "Skills guide revision failed: #{post.errors.full_messages.join(', ')}" unless revised
    end
    translated_post = post.localizations.find_by(locale: "fr")
    translated_title = topic.localizations.find_by(locale: "fr")&.title
    if translated_post&.raw != fr || translated_title != FR_TITLE
      CommunityLocalization.translate_topic(topic, actor, FR_TITLE, fr)
    end
    # Discourse leaves the version unchanged when the submitted translation text matches.
    if translated_post && translated_post.raw == fr && translated_post.post_version != post.version
      translated_post.update!(post_version: post.version)
    end
    topic
  end
end
