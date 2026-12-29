package com.listings.api.listing;

import java.util.ArrayList;
import java.util.List;

import com.listings.api.IntegrationTest;
import com.mongodb.client.model.Indexes;
import org.bson.Document;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.assertThat;

class ListingIndexesTests extends IntegrationTest {

	private static final String OUTDATED = "listingType_1_firstSeenAt_-1";

	private static final String CURRENT = "listingType_1_firstSeenAt_-1__id_-1";

	@Autowired
	private ListingIndexes indexes;

	@Test
	void replacesTheNewestIndexWithoutTheTiebreaker() {
		mongo.getCollection(Listing.COLLECTION)
			.createIndex(Indexes.compoundIndex(Indexes.ascending("listingType"), Indexes.descending("firstSeenAt")));
		assertThat(names()).contains(OUTDATED);

		indexes.run(null);

		assertThat(names()).contains(CURRENT).doesNotContain(OUTDATED);
	}

	@Test
	void newestFirstNeedsNoSortInMemory() {
		upsert(duproprio("a", "Montréal", 1000), duproprio("b", "Montréal", 1200));

		Document plan = mongo.getCollection(Listing.COLLECTION)
			.find(new Document("listingType", "RENT"))
			.sort(ListingSort.NEWEST.toSort().stream()
				.collect(Document::new, (d, o) -> d.append(o.getProperty(), o.isAscending() ? 1 : -1), Document::putAll))
			.explain()
			.get("queryPlanner", Document.class)
			.get("winningPlan", Document.class);

		assertThat(plan.toJson()).contains(CURRENT).doesNotContain("\"SORT\"");
	}

	private List<String> names() {
		List<String> names = new ArrayList<>();
		mongo.getCollection(Listing.COLLECTION).listIndexes().forEach(i -> names.add(i.getString("name")));
		return names;
	}

}
