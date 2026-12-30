# frozen_string_literal: true

# Mirror rendered routes, not collections. Posts remain unique for pagination,
# archives, tags and the feed. Run after the archive/pagination generators.
Jekyll::Hooks.register :site, :pre_render do |site|
  routes = site.pages.select do |page|
    %w[home category tag page].include?(page.data["layout"]) ||
      page.url == "/assets/js/data/search.json"
  end

  (routes + site.collections["tabs"].docs + site.posts.docs).each do |source|
    path = source.url
    source.data["original_url"] = path
    english = Jekyll::PageWithoutAFile.new(site, site.source, "en", source.relative_path)
    english.content = source.content
    english.data.merge!(source.data)
    english.data.merge!("lang" => "en", "permalink" => "/en#{path}")
    english.data.delete("redirect_from")

    case source
    when Jekyll::Document
      english.data["collection"] = source.collection.label
      if source.collection.label == "posts"
        english.data["previous"] = source.previous_doc
        english.data["next"] = source.next_doc
        file = site.in_source_dir("_translations/en", File.basename(source.relative_path))
        if File.file?(file)
          english.content = File.read(file, encoding: "UTF-8")
          english.data["body_lang"] = "en"
        end
      end
    when Jekyll::Archives::Archive
      english.data["title"] = source.title
      english.data["posts"] = source.posts
    else
      english.pager = source.pager
    end

    %w[title description].each do |key|
      english.data[key] = source.data["#{key}_en"] if source.data["#{key}_en"]
    end
    english.data["description"] ||= site.config["description_en"] unless english.data["collection"] == "posts"
    site.pages << english
  end
end

module BilingualLinks
  def locale_path(path, lang)
    lang == "en" ? "/en#{path}" : path
  end

  def post_title(post, lang)
    (post["title_en"] if lang == "en") || post["title"]
  end
end

Liquid::Template.register_filter(BilingualLinks)
